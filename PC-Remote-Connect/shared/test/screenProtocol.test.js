import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERROR_CODES,
  SCREEN_COMMAND_TYPES,
  SCREEN_DEFAULT_SETTINGS,
  SCREEN_ENCODINGS,
  SCREEN_HEADER_BYTES,
  SCREEN_MAX_FRAME_BYTES,
  SCREEN_QUALITY_MODES,
  SCREEN_RESOLUTION_MODES,
  SCREEN_STREAM_STATES,
  buildScreenConfigureCommand,
  buildScreenStartCommand,
  buildScreenStatusPayload,
  buildScreenStopCommand,
  computeScaledDimensions,
  decodeEncryptedScreenFrame,
  encodeEncryptedScreenFrame,
  isBinaryScreenFrame,
  randomBytes,
  resolveEffectiveStreamSettings,
  validateScreenControlCommand,
  validateScreenErrorPayload,
  validateScreenFrameMetadata,
  validateScreenStatusPayload,
} from '../index.js';

test('Binary SCRN AEAD frame round-trip, tamper rejection, stale sequence defense, and bounds checking', () => {
  const sessionKey = randomBytes(32);
  const wrongKey = randomBytes(32);
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0xff, 0xd9]);

  const packet = encodeEncryptedScreenFrame({
    sessionKey,
    sequence: 1,
    width: 1280,
    height: 720,
    displayIndex: 1,
    encoding: SCREEN_ENCODINGS.JPEG,
    timestampMs: 1730000000000,
    frameBytes: fakeJpeg,
  });

  assert.equal(isBinaryScreenFrame(packet), true);
  assert.ok(packet.length > SCREEN_HEADER_BYTES);

  const decoded = decodeEncryptedScreenFrame({
    sessionKey,
    rawFrame: packet,
    lastSeenSequence: 0,
  });
  assert.equal(decoded.ok, true);
  assert.equal(decoded.sequence, 1);
  assert.equal(decoded.width, 1280);
  assert.equal(decoded.height, 720);
  assert.equal(decoded.displayIndex, 1);
  assert.equal(decoded.encoding, SCREEN_ENCODINGS.JPEG);
  assert.deepEqual(Array.from(decoded.frameBytes), Array.from(fakeJpeg));

  // Replay / duplicate sequence must be rejected as stale
  const replay = decodeEncryptedScreenFrame({
    sessionKey,
    rawFrame: packet,
    lastSeenSequence: 1,
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.stale, true);

  // Wrong key rejected
  const badKey = decodeEncryptedScreenFrame({
    sessionKey: wrongKey,
    rawFrame: packet,
    lastSeenSequence: 0,
  });
  assert.equal(badKey.ok, false);

  // Tampered ciphertext rejected
  const tampered = new Uint8Array(packet);
  tampered[tampered.length - 1] ^= 0xff;
  const badTag = decodeEncryptedScreenFrame({
    sessionKey,
    rawFrame: tampered,
    lastSeenSequence: 0,
  });
  assert.equal(badTag.ok, false);

  // Tampered header width breaks or fails validation/bounds
  const badDimPacket = new Uint8Array(packet);
  badDimPacket[10] = 0;
  badDimPacket[11] = 10; // width = 10 < 64 min
  const badDims = decodeEncryptedScreenFrame({
    sessionKey,
    rawFrame: badDimPacket,
    lastSeenSequence: 0,
  });
  assert.equal(badDims.ok, false);

  // Oversized frame rejected before encryption
  assert.throws(() => {
    encodeEncryptedScreenFrame({
      sessionKey,
      sequence: 2,
      width: 1280,
      height: 720,
      frameBytes: new Uint8Array(SCREEN_MAX_FRAME_BYTES + 1),
    });
  });

  // WebP encoding round-trip works
  const webpPacket = encodeEncryptedScreenFrame({
    sessionKey,
    sequence: 2,
    width: 854,
    height: 480,
    encoding: SCREEN_ENCODINGS.WEBP,
    frameBytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
  });
  const webpDecoded = decodeEncryptedScreenFrame({
    sessionKey,
    rawFrame: webpPacket,
    lastSeenSequence: 1,
  });
  assert.equal(webpDecoded.ok, true);
  assert.equal(webpDecoded.encoding, SCREEN_ENCODINGS.WEBP);
});

test('Resolution scaling preserves aspect ratio and resolves adaptive stream presets cleanly', () => {
  const hd = computeScaledDimensions(1920, 1080, 1280, 720);
  assert.deepEqual(hd, { width: 1280, height: 720 });

  const ultrawide = computeScaledDimensions(2560, 1080, 1280, 720);
  assert.equal(ultrawide.width, 1280);
  assert.equal(ultrawide.height, 540);
  assert.equal(ultrawide.width % 2, 0);
  assert.equal(ultrawide.height % 2, 0);

  const autoNormal = resolveEffectiveStreamSettings({
    resolution: SCREEN_RESOLUTION_MODES.AUTO,
    fps: 15,
    quality: SCREEN_QUALITY_MODES.BALANCED,
  });
  assert.equal(autoNormal.effectiveResolution, SCREEN_RESOLUTION_MODES.MEDIUM);

  const autoCongested = resolveEffectiveStreamSettings(
    { resolution: SCREEN_RESOLUTION_MODES.AUTO, fps: 30, quality: SCREEN_QUALITY_MODES.HIGH },
    { congested: true }
  );
  assert.equal(autoCongested.effectiveResolution, SCREEN_RESOLUTION_MODES.LOW);
  assert.equal(autoCongested.effectiveQuality, SCREEN_QUALITY_MODES.LOW);
  assert.equal(autoCongested.fps, 10);

  const cappedFps = resolveEffectiveStreamSettings(
    { resolution: SCREEN_RESOLUTION_MODES.MEDIUM, fps: 30 },
    { maxSupportedFps: 20 }
  );
  assert.equal(cappedFps.fps, 20);
});

test('Screen control, metadata, status, and error Zod schemas reject invalid inputs', () => {
  const startCmd = buildScreenStartCommand(SCREEN_DEFAULT_SETTINGS);
  assert.equal(validateScreenControlCommand(startCmd).success, true);

  const stopCmd = buildScreenStopCommand('user_stopped');
  assert.equal(validateScreenControlCommand(stopCmd).success, true);

  const cfgCmd = buildScreenConfigureCommand({ fps: 20, quality: 'high' });
  assert.equal(validateScreenControlCommand(cfgCmd).success, true);

  assert.equal(
    validateScreenControlCommand({
      type: SCREEN_COMMAND_TYPES.START,
      payload: { fps: 144 }, // unsupported FPS
    }).success,
    false
  );

  assert.equal(
    validateScreenControlCommand({
      type: SCREEN_COMMAND_TYPES.CONFIGURE,
      payload: {}, // empty configure payload disallowed
    }).success,
    false
  );

  const statusBuilt = buildScreenStatusPayload({
    state: SCREEN_STREAM_STATES.STREAMING,
    active: true,
    actualWidth: 1280,
    actualHeight: 720,
    measuredFps: 15,
  });
  assert.equal(validateScreenStatusPayload(statusBuilt.payload).success, true);

  assert.equal(
    validateScreenFrameMetadata({
      sequence: 10,
      width: 1280,
      height: 720,
      encoding: 'jpeg',
    }).success,
    true
  );

  assert.equal(
    validateScreenFrameMetadata({
      sequence: 0, // must be >= 1
      width: 1280,
      height: 720,
      encoding: 'jpeg',
    }).success,
    false
  );

  assert.equal(
    validateScreenErrorPayload({
      code: ERROR_CODES.SCREEN_WIFI_REQUIRED,
      message: 'Wi-Fi required',
      recoverable: false,
    }).success,
    true
  );
});
