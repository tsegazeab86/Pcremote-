import { decodeBase64, encodeBase64 } from '../cryptoSession.js';

export const BLE_SERVICE_UUID = '9c4e0001-7b2e-4f8a-9b10-5c3a8d1e7000';
export const BLE_COMMAND_CHAR_UUID = '9c4e0002-7b2e-4f8a-9b10-5c3a8d1e7000';
export const BLE_RESPONSE_CHAR_UUID = '9c4e0003-7b2e-4f8a-9b10-5c3a8d1e7000';
export const BLE_STATUS_CHAR_UUID = '9c4e0004-7b2e-4f8a-9b10-5c3a8d1e7000';

export const BLE_TRANSPORT_VERSION = 1;
export const BLE_HEADER_BYTES = 6;
export const BLE_MIN_CHUNK_BYTES = 20;
export const BLE_DEFAULT_CHUNK_BYTES = 20;
export const BLE_MAX_CHUNK_BYTES = 180;
export const BLE_MAX_MESSAGE_BYTES = 8192;
export const BLE_MAX_FRAGMENTS = 128;
export const BLE_FRAGMENT_TIMEOUT_MS = 8000;
export const BLE_COMMAND_QUEUE_LIMIT = 24;
export const BLE_POINTER_THROTTLE_MS = 28;
export const BLE_CONNECT_TIMEOUT_MS = 12000;
export const BLE_DISCOVERY_TIMEOUT_MS = 10000;

const FLAG_START = 0x01;
const FLAG_END = 0x02;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function normalizeBleUuid(uuid) {
  if (typeof uuid !== 'string') return '';
  return uuid.trim().toLowerCase();
}

export function stripUuidDashes(uuid) {
  return normalizeBleUuid(uuid).replace(/-/g, '');
}

export function uuidsMatch(a, b) {
  return stripUuidDashes(a) !== '' && stripUuidDashes(a) === stripUuidDashes(b);
}

/**
 * Clamp BLE write/notify chunk size safely between baseline ATT MTU (20B) and negotiated MTU cap.
 */
export function resolveSafeChunkBytes(requestedMtuOrChunk = BLE_DEFAULT_CHUNK_BYTES) {
  const num = Number(requestedMtuOrChunk);
  if (!Number.isFinite(num)) return BLE_DEFAULT_CHUNK_BYTES;
  return Math.max(BLE_MIN_CHUNK_BYTES, Math.min(BLE_MAX_CHUNK_BYTES, Math.floor(num)));
}

/**
 * Fragment a JSON-serializable protocol envelope into length- and size-bounded BLE ATT frames.
 * Header format (6 bytes): [version(1), flags(1), msgIdHi(1), msgIdLo(1), chunkIndex(1), totalChunks(1)].
 */
export function fragmentBlePayload(envelopeObj, options = {}) {
  const chunkBytes = resolveSafeChunkBytes(options.maxChunkBytes ?? BLE_DEFAULT_CHUNK_BYTES);
  const maxBodyPerChunk = chunkBytes - BLE_HEADER_BYTES;
  if (maxBodyPerChunk <= 0) {
    throw new Error('BLE chunk size too small for frame header');
  }

  const rawJson = JSON.stringify(envelopeObj);
  const payloadBytes = textEncoder.encode(rawJson);

  if (payloadBytes.length === 0) {
    throw new Error('BLE payload cannot be empty');
  }

  if (payloadBytes.length > BLE_MAX_MESSAGE_BYTES) {
    const err = new Error(
      `BLE message size (${payloadBytes.length} bytes) exceeds ${BLE_MAX_MESSAGE_BYTES}-byte limit`
    );
    err.code = 'ERR_MESSAGE_TOO_LARGE';
    throw err;
  }

  const totalChunks = Math.ceil(payloadBytes.length / maxBodyPerChunk);
  if (totalChunks > BLE_MAX_FRAGMENTS) {
    const err = new Error(
      `BLE fragment count (${totalChunks}) exceeds ${BLE_MAX_FRAGMENTS}-fragment limit`
    );
    err.code = 'ERR_MESSAGE_TOO_LARGE';
    throw err;
  }

  const msgId = ((Number(options.msgId) || 1) % 65535) + 1;
  const frames = [];
  const base64Frames = [];

  for (let i = 0; i < totalChunks; i += 1) {
    const start = i * maxBodyPerChunk;
    const end = Math.min(payloadBytes.length, start + maxBodyPerChunk);
    const slice = payloadBytes.subarray(start, end);

    const frame = new Uint8Array(BLE_HEADER_BYTES + slice.length);
    let flags = 0;
    if (i === 0) flags |= FLAG_START;
    if (i === totalChunks - 1) flags |= FLAG_END;

    frame[0] = BLE_TRANSPORT_VERSION;
    frame[1] = flags;
    frame[2] = (msgId >> 8) & 0xff;
    frame[3] = msgId & 0xff;
    frame[4] = i;
    frame[5] = totalChunks;
    frame.set(slice, BLE_HEADER_BYTES);

    frames.push(frame);
    base64Frames.push(encodeBase64(frame));
  }

  return {
    msgId,
    totalChunks,
    byteLength: payloadBytes.length,
    frames,
    base64Frames,
  };
}

/**
 * Stateful bounded reassembler for incoming fragmented BLE characteristic writes/notifications.
 * Guards against malformed headers, out-of-range chunk indices, oversized totals, and stale partial frames.
 */
export class BleFrameReassembler {
  constructor(options = {}) {
    this.maxMessageBytes = options.maxMessageBytes ?? BLE_MAX_MESSAGE_BYTES;
    this.maxFragments = options.maxFragments ?? BLE_MAX_FRAGMENTS;
    this.fragmentTimeoutMs = options.fragmentTimeoutMs ?? BLE_FRAGMENT_TIMEOUT_MS;
    this.maxInFlightMessages = options.maxInFlightMessages ?? 4;
    /** @type {Map<number, { total: number, chunks: Map<number, Uint8Array>, totalBytes: number, createdAt: number }>} */
    this.inFlight = new Map();
  }

  pruneExpired(now = Date.now()) {
    for (const [msgId, entry] of this.inFlight.entries()) {
      if (now - entry.createdAt > this.fragmentTimeoutMs) {
        this.inFlight.delete(msgId);
      }
    }
  }

  clear() {
    this.inFlight.clear();
  }

  /**
   * Push either a Uint8Array/Buffer or base64-encoded BLE characteristic chunk.
   * Returns `{ status: 'pending' | 'complete' | 'error', payload?, text?, code?, message? }`.
   */
  pushChunk(rawInput) {
    this.pruneExpired();

    let bytes;
    try {
      if (rawInput instanceof Uint8Array) {
        bytes = rawInput;
      } else if (typeof rawInput === 'string') {
        bytes = decodeBase64(rawInput);
      } else {
        return {
          status: 'error',
          code: 'ERR_INVALID_MESSAGE_FORMAT',
          message: 'BLE frame must be binary or base64',
        };
      }
    } catch {
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Malformed base64 BLE chunk',
      };
    }

    if (bytes.length <= BLE_HEADER_BYTES || bytes.length > BLE_MAX_CHUNK_BYTES) {
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Invalid BLE frame length',
      };
    }

    const version = bytes[0];
    const flags = bytes[1];
    const msgId = (bytes[2] << 8) | bytes[3];
    const chunkIndex = bytes[4];
    const totalChunks = bytes[5];

    if (
      version !== BLE_TRANSPORT_VERSION ||
      msgId === 0 ||
      totalChunks < 1 ||
      totalChunks > this.maxFragments ||
      chunkIndex >= totalChunks
    ) {
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Invalid BLE fragment header',
      };
    }

    if (chunkIndex === 0 && (flags & FLAG_START) === 0) {
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Missing START flag on initial BLE fragment',
      };
    }

    if (chunkIndex === totalChunks - 1 && (flags & FLAG_END) === 0) {
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Missing END flag on final BLE fragment',
      };
    }

    const body = bytes.subarray(BLE_HEADER_BYTES);
    let entry = this.inFlight.get(msgId);

    if (!entry) {
      if (this.inFlight.size >= this.maxInFlightMessages) {
        // Evict oldest incomplete assembly safely so active connections cannot wedge
        const oldestKey = this.inFlight.keys().next().value;
        this.inFlight.delete(oldestKey);
      }
      entry = {
        total: totalChunks,
        chunks: new Map(),
        totalBytes: 0,
        createdAt: Date.now(),
      };
      this.inFlight.set(msgId, entry);
    }

    if (entry.total !== totalChunks) {
      this.inFlight.delete(msgId);
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Mismatched BLE total fragment count',
      };
    }

    if (entry.chunks.has(chunkIndex)) {
      this.inFlight.delete(msgId);
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Duplicate BLE fragment index',
      };
    }

    const nextSize = entry.totalBytes + body.length;
    if (nextSize > this.maxMessageBytes) {
      this.inFlight.delete(msgId);
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Reassembled BLE message exceeds maximum allowed byte limit',
      };
    }

    entry.chunks.set(chunkIndex, body);
    entry.totalBytes = nextSize;

    if (entry.chunks.size < entry.total) {
      return { status: 'pending', msgId, received: entry.chunks.size, total: entry.total };
    }

    this.inFlight.delete(msgId);

    const combined = new Uint8Array(entry.totalBytes);
    let offset = 0;
    for (let i = 0; i < entry.total; i += 1) {
      const part = entry.chunks.get(i);
      if (!part) {
        return {
          status: 'error',
          code: 'ERR_INVALID_MESSAGE_FORMAT',
          message: 'Incomplete BLE fragment sequence',
        };
      }
      combined.set(part, offset);
      offset += part.length;
    }

    try {
      const text = textDecoder.decode(combined);
      const parsed = JSON.parse(text);
      return { status: 'complete', msgId, payload: parsed, text };
    } catch {
      return {
        status: 'error',
        code: 'ERR_INVALID_MESSAGE_FORMAT',
        message: 'Reassembled BLE payload is not valid JSON',
      };
    }
  }
}
