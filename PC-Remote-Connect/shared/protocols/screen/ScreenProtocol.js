import nacl from 'tweetnacl';
import { randomBytes } from '../cryptoSession.js';

export const SCREEN_PROTOCOL_VERSION = 1;
export const SCREEN_FRAME_MAGIC_BYTES = [0x53, 0x43, 0x52, 0x4e]; // "SCRN"
export const SCREEN_HEADER_BYTES = 48;
export const SCREEN_MAX_FRAME_BYTES = 1536 * 1024; // 1.5 MiB cap per compressed frame
export const SCREEN_MAX_BUFFERED_BYTES = 256 * 1024; // 256 KiB WebSocket backpressure limit
export const SCREEN_MIN_DIMENSION = 64;
export const SCREEN_MAX_DIMENSION = 7680;

export const SCREEN_ENCODINGS = Object.freeze({
  JPEG: 'jpeg',
  WEBP: 'webp',
});

const ENCODING_TO_BYTE = Object.freeze({
  [SCREEN_ENCODINGS.JPEG]: 1,
  [SCREEN_ENCODINGS.WEBP]: 2,
});

const BYTE_TO_ENCODING = Object.freeze({
  1: SCREEN_ENCODINGS.JPEG,
  2: SCREEN_ENCODINGS.WEBP,
});

export const SCREEN_RESOLUTION_MODES = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  AUTO: 'auto',
});

export const SCREEN_QUALITY_MODES = Object.freeze({
  LOW: 'low',
  BALANCED: 'balanced',
  HIGH: 'high',
});

export const SCREEN_ALLOWED_FPS = Object.freeze([5, 10, 15, 20, 30]);

export const SCREEN_RESOLUTION_PRESETS = Object.freeze({
  [SCREEN_RESOLUTION_MODES.LOW]: Object.freeze({ maxWidth: 854, maxHeight: 480 }),
  [SCREEN_RESOLUTION_MODES.MEDIUM]: Object.freeze({ maxWidth: 1280, maxHeight: 720 }),
  [SCREEN_RESOLUTION_MODES.HIGH]: Object.freeze({ maxWidth: 1920, maxHeight: 1080 }),
  [SCREEN_RESOLUTION_MODES.AUTO]: Object.freeze({ maxWidth: 1280, maxHeight: 720 }),
});

export const SCREEN_QUALITY_PRESETS = Object.freeze({
  [SCREEN_QUALITY_MODES.LOW]: Object.freeze({ jpegQuality: 45, webpQuality: 42 }),
  [SCREEN_QUALITY_MODES.BALANCED]: Object.freeze({ jpegQuality: 68, webpQuality: 65 }),
  [SCREEN_QUALITY_MODES.HIGH]: Object.freeze({ jpegQuality: 85, webpQuality: 82 }),
});

export const SCREEN_DEFAULT_SETTINGS = Object.freeze({
  resolution: SCREEN_RESOLUTION_MODES.MEDIUM,
  fps: 15,
  quality: SCREEN_QUALITY_MODES.BALANCED,
  displayIndex: 0,
  encoding: SCREEN_ENCODINGS.JPEG,
});

export const SCREEN_STREAM_STATES = Object.freeze({
  IDLE: 'IDLE',
  STARTING: 'STARTING',
  STREAMING: 'STREAMING',
  STOPPING: 'STOPPING',
  ERROR: 'ERROR',
});

/**
 * Clamp and adjust requested screen stream settings against host capability and recent backpressure.
 */
export function resolveEffectiveStreamSettings(requested = {}, adaptiveHint = {}) {
  const resolution = Object.values(SCREEN_RESOLUTION_MODES).includes(requested.resolution)
    ? requested.resolution
    : SCREEN_DEFAULT_SETTINGS.resolution;
  const quality = Object.values(SCREEN_QUALITY_MODES).includes(requested.quality)
    ? requested.quality
    : SCREEN_DEFAULT_SETTINGS.quality;
  const encoding = Object.values(SCREEN_ENCODINGS).includes(requested.encoding)
    ? requested.encoding
    : SCREEN_DEFAULT_SETTINGS.encoding;
  const displayIndex =
    Number.isInteger(requested.displayIndex) && requested.displayIndex >= 0 && requested.displayIndex <= 15
      ? requested.displayIndex
      : 0;

  let fps = SCREEN_ALLOWED_FPS.includes(requested.fps) ? requested.fps : SCREEN_DEFAULT_SETTINGS.fps;

  // Prevent invalid or unsustainable combinations cleanly
  const maxSupportedFps =
    Number.isInteger(adaptiveHint.maxSupportedFps) && adaptiveHint.maxSupportedFps >= 5
      ? adaptiveHint.maxSupportedFps
      : 30;
  if (fps > maxSupportedFps) {
    fps = SCREEN_ALLOWED_FPS.filter((f) => f <= maxSupportedFps).pop() || 15;
  }

  let effectiveResolution = resolution;
  let effectiveQuality = quality;
  if (resolution === SCREEN_RESOLUTION_MODES.AUTO) {
    if (adaptiveHint.congested) {
      effectiveResolution = SCREEN_RESOLUTION_MODES.LOW;
      effectiveQuality = SCREEN_QUALITY_MODES.LOW;
      fps = Math.min(fps, 10);
    } else if (adaptiveHint.highHeadroom) {
      effectiveResolution = SCREEN_RESOLUTION_MODES.HIGH;
    } else {
      effectiveResolution = SCREEN_RESOLUTION_MODES.MEDIUM;
    }
  }

  const preset = SCREEN_RESOLUTION_PRESETS[effectiveResolution];
  const qualityPreset = SCREEN_QUALITY_PRESETS[effectiveQuality];

  return {
    resolution,
    effectiveResolution,
    fps,
    quality,
    effectiveQuality,
    displayIndex,
    encoding,
    maxWidth: preset.maxWidth,
    maxHeight: preset.maxHeight,
    encoderQuality:
      encoding === SCREEN_ENCODINGS.WEBP ? qualityPreset.webpQuality : qualityPreset.jpegQuality,
  };
}

/**
 * Fit source display dimensions into bounded preset box while preserving exact aspect ratio and even dimensions.
 */
export function computeScaledDimensions(srcWidth, srcHeight, maxWidth, maxHeight) {
  const safeSrcW = Math.max(SCREEN_MIN_DIMENSION, Math.min(SCREEN_MAX_DIMENSION, Math.round(srcWidth)));
  const safeSrcH = Math.max(SCREEN_MIN_DIMENSION, Math.min(SCREEN_MAX_DIMENSION, Math.round(srcHeight)));

  const scale = Math.min(1, maxWidth / safeSrcW, maxHeight / safeSrcH);
  const width = Math.max(SCREEN_MIN_DIMENSION, Math.floor((safeSrcW * scale) / 2) * 2);
  const height = Math.max(SCREEN_MIN_DIMENSION, Math.floor((safeSrcH * scale) / 2) * 2);
  return { width, height };
}

/**
 * Normalize incoming WebSocket binary buffer types (ArrayBuffer / Uint8Array / Node Buffer) into Uint8Array.
 */
export function toUint8Array(raw) {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  return null;
}

/**
 * Quick prefix check distinguishing SCRN binary frames from JSON text envelopes.
 */
export function isBinaryScreenFrame(raw) {
  const bytes = toUint8Array(raw);
  if (!bytes || bytes.length < SCREEN_HEADER_BYTES) return false;
  return (
    bytes[0] === SCREEN_FRAME_MAGIC_BYTES[0] &&
    bytes[1] === SCREEN_FRAME_MAGIC_BYTES[1] &&
    bytes[2] === SCREEN_FRAME_MAGIC_BYTES[2] &&
    bytes[3] === SCREEN_FRAME_MAGIC_BYTES[3]
  );
}

/**
 * Pack & AEAD-encrypt a binary screen frame (`SCRN` v1 + 48-byte metadata header + XSalsa20-Poly1305 ciphertext).
 *
 * Binary layout:
 *  [0..3]   Magic "SCRN"
 *  [4]      Protocol version (1)
 *  [5]      Encoding (1=jpeg, 2=webp)
 *  [6..9]   uint32 BE sequence
 *  [10..11] uint16 BE width
 *  [12..13] uint16 BE height
 *  [14..15] uint16 BE displayIndex
 *  [16..23] float64 BE timestampMs
 *  [24..47] 24-byte NaCl nonce (bytes 20..23 embed sequence for domain separation)
 *  [48..end] XSalsa20-Poly1305 encrypted encoded image bytes
 */
export function encodeEncryptedScreenFrame({
  sessionKey,
  sequence,
  width,
  height,
  displayIndex = 0,
  encoding = SCREEN_ENCODINGS.JPEG,
  timestampMs = Date.now(),
  frameBytes,
}) {
  if (!(sessionKey instanceof Uint8Array) || sessionKey.length !== nacl.secretbox.keyLength) {
    throw new Error('Valid 32-byte sessionKey is required');
  }
  const bytes = toUint8Array(frameBytes);
  if (!bytes || bytes.length === 0 || bytes.length > SCREEN_MAX_FRAME_BYTES) {
    throw new Error(`Invalid screen frame byte length (${bytes?.length ?? 0})`);
  }
  const encByte = ENCODING_TO_BYTE[encoding];
  if (!encByte) {
    throw new Error(`Unsupported screen encoding: ${encoding}`);
  }
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 0xffffffff) {
    throw new Error(`Invalid screen sequence number: ${sequence}`);
  }
  if (
    !Number.isInteger(width) ||
    width < SCREEN_MIN_DIMENSION ||
    width > SCREEN_MAX_DIMENSION ||
    !Number.isInteger(height) ||
    height < SCREEN_MIN_DIMENSION ||
    height > SCREEN_MAX_DIMENSION
  ) {
    throw new Error(`Invalid frame dimensions: ${width}x${height}`);
  }

  const nonce = randomBytes(nacl.secretbox.nonceLength);
  // Stamp domain tag + sequence into tail of random nonce to isolate screen stream nonce space
  nonce[0] = 0x53;
  nonce[1] = 0x43;
  nonce[20] = (sequence >>> 24) & 0xff;
  nonce[21] = (sequence >>> 16) & 0xff;
  nonce[22] = (sequence >>> 8) & 0xff;
  nonce[23] = sequence & 0xff;

  const boxed = nacl.secretbox(bytes, nonce, sessionKey);
  const packet = new Uint8Array(SCREEN_HEADER_BYTES + boxed.length);
  packet[0] = SCREEN_FRAME_MAGIC_BYTES[0];
  packet[1] = SCREEN_FRAME_MAGIC_BYTES[1];
  packet[2] = SCREEN_FRAME_MAGIC_BYTES[2];
  packet[3] = SCREEN_FRAME_MAGIC_BYTES[3];
  packet[4] = SCREEN_PROTOCOL_VERSION;
  packet[5] = encByte;

  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
  view.setUint32(6, sequence, false);
  view.setUint16(10, width, false);
  view.setUint16(12, height, false);
  view.setUint16(14, Math.max(0, Math.min(65535, displayIndex)), false);
  view.setFloat64(16, timestampMs, false);

  packet.set(nonce, 24);
  packet.set(boxed, SCREEN_HEADER_BYTES);
  return packet;
}

/**
 * Validate binary header, verify XSalsa20-Poly1305 AEAD tag, and reject stale/out-of-order frames.
 */
export function decodeEncryptedScreenFrame({
  sessionKey,
  rawFrame,
  lastSeenSequence = 0,
}) {
  if (!(sessionKey instanceof Uint8Array) || sessionKey.length !== nacl.secretbox.keyLength) {
    return { ok: false, reason: 'Missing sessionKey' };
  }

  const packet = toUint8Array(rawFrame);
  if (!packet || packet.length <= SCREEN_HEADER_BYTES + nacl.secretbox.overheadLength) {
    return { ok: false, reason: 'Truncated binary screen frame' };
  }

  if (packet.length > SCREEN_HEADER_BYTES + nacl.secretbox.overheadLength + SCREEN_MAX_FRAME_BYTES) {
    return { ok: false, reason: 'Binary screen frame exceeds max size limit' };
  }

  if (!isBinaryScreenFrame(packet)) {
    return { ok: false, reason: 'Invalid screen frame magic header' };
  }

  if (packet[4] !== SCREEN_PROTOCOL_VERSION) {
    return { ok: false, reason: `Unsupported screen frame version: ${packet[4]}` };
  }

  const encoding = BYTE_TO_ENCODING[packet[5]];
  if (!encoding) {
    return { ok: false, reason: `Unsupported encoding id: ${packet[5]}` };
  }

  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength);
  const sequence = view.getUint32(6, false);
  const width = view.getUint16(10, false);
  const height = view.getUint16(12, false);
  const displayIndex = view.getUint16(14, false);
  const timestampMs = view.getFloat64(16, false);

  if (sequence < 1 || sequence <= lastSeenSequence) {
    return { ok: false, stale: true, reason: 'Stale or duplicate screen frame sequence' };
  }

  if (
    width < SCREEN_MIN_DIMENSION ||
    width > SCREEN_MAX_DIMENSION ||
    height < SCREEN_MIN_DIMENSION ||
    height > SCREEN_MAX_DIMENSION ||
    !Number.isFinite(timestampMs)
  ) {
    return { ok: false, reason: 'Invalid frame dimensions or timestamp' };
  }

  const nonce = packet.subarray(24, 48);
  const boxed = packet.subarray(SCREEN_HEADER_BYTES);
  const opened = nacl.secretbox.open(boxed, nonce, sessionKey);
  if (!opened) {
    return { ok: false, reason: 'Screen frame AEAD authentication failed' };
  }

  if (opened.length === 0 || opened.length > SCREEN_MAX_FRAME_BYTES) {
    return { ok: false, reason: 'Decrypted image frame exceeds allowed byte limit' };
  }

  return {
    ok: true,
    sequence,
    width,
    height,
    displayIndex,
    encoding,
    timestampMs,
    byteLength: opened.length,
    frameBytes: opened,
  };
}
