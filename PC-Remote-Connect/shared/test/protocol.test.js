import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROTOCOL_VERSION,
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MAX_KEYBOARD_TEXT_LENGTH,
  CONNECTION_STATUS,
  TRANSPORT_TYPES,
  ERROR_CODES,
  createProtocolEnvelope,
  validateProtocolEnvelope,
  validateHealthResponse,
  validatePCInfo,
  validateMouseCommand,
  validateKeyboardCommand,
  validateMediaCommand,
  validateMediaInfo,
  generateIdentityKeyPair,
  deriveSharedSecret,
  deriveSessionKey,
  computeAuthProof,
  verifyAuthProof,
  constantTimeEqualStrings,
  encryptSessionMessage,
  decryptSessionMessage,
  encodeBase64,
  randomBytes,
  validateQRPairingPayload,
  validateDiscoveryBeacon,
  validatePairRequestPayload,
  validateRemoteControlCommand,
} from '../index.js';

test('creates and validates protocol envelope', () => {
  const envelope = createProtocolEnvelope(MESSAGE_TYPES.PING, { seq: 1 });
  const result = validateProtocolEnvelope(envelope);
  assert.equal(result.success, true);
  assert.equal(result.data.version, PROTOCOL_VERSION);
  assert.equal(result.data.type, MESSAGE_TYPES.PING);
});

test('rejects unknown message types', () => {
  const result = validateProtocolEnvelope({
    version: PROTOCOL_VERSION,
    id: 'test-1234',
    type: 'ARBITRARY_SHELL_EXEC',
    timestamp: new Date().toISOString(),
    payload: {},
  });
  assert.equal(result.success, false);
});

test('validates health response contract', () => {
  const result = validateHealthResponse({
    status: 'ok',
    service: 'pc-remote-connect-agent',
    protocolVersion: PROTOCOL_VERSION,
    agentVersion: '0.2.0',
    platform: 'win32',
    controlEnabled: false,
    connectionStatus: CONNECTION_STATUS.DISCONNECTED,
    supportedTransports: [],
    timestamp: new Date().toISOString(),
  });
  assert.equal(result.success, true);
  assert.ok(ERROR_CODES.UNAUTHORIZED);
});

test('validates PC info model with optional missing metrics', () => {
  const valid = validatePCInfo({
    deviceId: 'pc-001',
    deviceName: 'DESKTOP-MAIN',
    operatingSystem: 'Windows 11 Pro',
    transport: TRANSPORT_TYPES.WIFI,
    connectionStatus: CONNECTION_STATUS.CONNECTED,
    cpuUsage: 24.5,
    batteryLevel: null,
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.batteryLevel, null);

  const invalid = validatePCInfo({
    deviceId: 'pc-001',
    deviceName: 'DESKTOP-MAIN',
    operatingSystem: 'Windows 11',
    connectionStatus: CONNECTION_STATUS.CONNECTED,
    cpuUsage: 150,
  });
  assert.equal(invalid.success, false);
});

test('validates bounded mouse commands and rejects arbitrary or unbounded payloads', () => {
  const moveValid = validateMouseCommand({
    type: MOUSE_COMMAND_TYPES.MOVE,
    payload: { deltaX: 6, deltaY: -4 },
  });
  assert.equal(moveValid.success, true);

  const moveTooLarge = validateMouseCommand({
    type: MOUSE_COMMAND_TYPES.MOVE,
    payload: { deltaX: 9999, deltaY: 0 },
  });
  assert.equal(moveTooLarge.success, false);

  const unknownCmd = validateMouseCommand({
    type: 'mouse.execShell',
    payload: {},
  });
  assert.equal(unknownCmd.success, false);
});

test('validates allowlisted keyboard commands and rejects over-length or unknown commands', () => {
  const validText = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.TEXT,
    payload: { text: 'Hello Windows PC!' },
  });
  assert.equal(validText.success, true);

  const emptyText = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.TEXT,
    payload: { text: '' },
  });
  assert.equal(emptyText.success, false);

  const overLengthText = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.TEXT,
    payload: { text: 'a'.repeat(MAX_KEYBOARD_TEXT_LENGTH + 1) },
  });
  assert.equal(overLengthText.success, false);

  const validSpecialKey = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.KEY,
    payload: { key: 'f5', modifiers: ['ctrl', 'shift'] },
  });
  assert.equal(validSpecialKey.success, true);

  const unknownKey = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.KEY,
    payload: { key: 'exec_powershell', modifiers: [] },
  });
  assert.equal(unknownKey.success, false);

  const validShortcut = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.SHORTCUT,
    payload: { shortcutId: 'alt+tab' },
  });
  assert.equal(validShortcut.success, true);

  const unknownShortcut = validateKeyboardCommand({
    type: KEYBOARD_COMMAND_TYPES.SHORTCUT,
    payload: { shortcutId: 'ctrl+alt+rm-rf' },
  });
  assert.equal(unknownShortcut.success, false);
});

test('validates allowlisted media commands and optional media metadata', () => {
  const toggleCmd = validateMediaCommand({
    type: MEDIA_COMMAND_TYPES.TOGGLE,
    payload: {},
  });
  assert.equal(toggleCmd.success, true);

  const volUpCmd = validateMediaCommand({
    type: MEDIA_COMMAND_TYPES.VOLUME_UP,
    payload: {},
  });
  assert.equal(volUpCmd.success, true);

  const unknownMedia = validateMediaCommand({
    type: 'media.formatDrive',
    payload: {},
  });
  assert.equal(unknownMedia.success, false);

  const validInfo = validateMediaInfo({
    title: 'Sample Track',
    artist: null,
    playbackStatus: 'playing',
    isMuted: false,
    volumeLevel: 65,
  });
  assert.equal(validInfo.success, true);

  const invalidVolumeInfo = validateMediaInfo({
    volumeLevel: 140,
  });
  assert.equal(invalidVolumeInfo.success, false);
});

test('derives matching X25519 session keys, verifies auth proofs, and blocks AEAD replay', () => {
  const pcKeys = generateIdentityKeyPair();
  const phoneKeys = generateIdentityKeyPair();
  const clientNonce = encodeBase64(randomBytes(24));
  const serverNonce = encodeBase64(randomBytes(24));

  const pcShared = deriveSharedSecret(phoneKeys.publicKey, pcKeys.secretKey);
  const phoneShared = deriveSharedSecret(pcKeys.publicKey, phoneKeys.secretKey);

  const pcSessionKey = deriveSessionKey(pcShared, clientNonce, serverNonce, 'challenge-1');
  const phoneSessionKey = deriveSessionKey(phoneShared, clientNonce, serverNonce, 'challenge-1');

  const proof = computeAuthProof(phoneSessionKey, 'client', serverNonce);
  assert.equal(verifyAuthProof(pcSessionKey, 'client', serverNonce, proof), true);
  assert.equal(verifyAuthProof(pcSessionKey, 'client', serverNonce, 'invalid-proof'), false);
  assert.equal(constantTimeEqualStrings('ABCD-1234', 'ABCD-1234'), true);
  assert.equal(constantTimeEqualStrings('ABCD-1234', 'ABCD-1235'), false);

  const enc1 = encryptSessionMessage(phoneSessionKey, 1, { type: 'PING', ok: true });
  const dec1 = decryptSessionMessage(pcSessionKey, enc1, 0);
  assert.equal(dec1.ok, true);
  assert.equal(dec1.seq, 1);
  assert.equal(dec1.data.type, 'PING');

  // Replaying sequence 1 after lastSeenSeq === 1 must fail
  const replay = decryptSessionMessage(pcSessionKey, enc1, dec1.seq);
  assert.equal(replay.ok, false);

  // Tampering ciphertext must fail AEAD verification
  const tampered = { ...enc1, c: `A${enc1.c.slice(1)}` };
  const tamperedRes = decryptSessionMessage(pcSessionKey, tampered, 1);
  assert.equal(tamperedRes.ok, false);
});

test('validates Stage 7 QR pairing payload, discovery beacon, pair request, and remote control union', () => {
  const pcKeys = generateIdentityKeyPair();
  const phoneKeys = generateIdentityKeyPair();

  const qrOk = validateQRPairingPayload({
    v: 1,
    protocolVersion: PROTOCOL_VERSION,
    pcDeviceId: 'pc-desktop-01',
    pcName: 'WORKSTATION',
    host: '192.168.1.44',
    port: 48720,
    tls: false,
    pairingId: 'pairing-12345678',
    pairingCode: 'XK92M4PQ',
    pcPublicKey: pcKeys.publicKey,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  });
  assert.equal(qrOk.success, true);

  const beaconOk = validateDiscoveryBeacon({
    service: 'pc-remote-connect-agent',
    protocolVersion: PROTOCOL_VERSION,
    agentVersion: '0.2.0',
    pcDeviceId: 'pc-desktop-01',
    deviceName: 'WORKSTATION',
    platform: 'win32',
    host: '192.168.1.44',
    port: 48720,
    tlsEnabled: false,
    pairingActive: true,
    availability: 'ready',
  });
  assert.equal(beaconOk.success, true);

  const pairReqOk = validatePairRequestPayload({
    deviceId: 'android-01',
    deviceName: 'Pixel Phone',
    clientPublicKey: phoneKeys.publicKey,
    clientNonce: encodeBase64(randomBytes(24)),
    pairingCode: 'XK92M4PQ',
  });
  assert.equal(pairReqOk.success, true);

  assert.equal(
    validateRemoteControlCommand({
      type: MOUSE_COMMAND_TYPES.MOVE,
      payload: { deltaX: 3, deltaY: -2 },
    }).success,
    true
  );
  assert.equal(
    validateRemoteControlCommand({
      type: 'system.shellExec',
      payload: { cmd: 'whoami' },
    }).success,
    false
  );
});
