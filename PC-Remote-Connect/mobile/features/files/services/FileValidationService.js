import {
  DEFAULT_MAX_FILE_BYTES,
  FILE_CHUNK_BYTES,
  validateSafeFileName,
} from '@pc-remote-connect/shared';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_LOOKUP = new Uint8Array(256).fill(255);
for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
  BASE64_LOOKUP[BASE64_ALPHABET.charCodeAt(i)] = i;
}

// 8190 bytes is the largest multiple of 3 below FILE_CHUNK_BYTES (8192), producing 10920 clean base64 chars per slice
export const BASE64_SLICE_CHAR_LENGTH = 10920;

export function encodeUint8ArrayToBase64(bytes) {
  if (!(bytes instanceof Uint8Array)) return '';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triple >> 18) & 0x3f];
    out += BASE64_ALPHABET[(triple >> 12) & 0x3f];
    out += has1 ? BASE64_ALPHABET[(triple >> 6) & 0x3f] : '=';
    out += has2 ? BASE64_ALPHABET[triple & 0x3f] : '=';
  }
  return out;
}

export function decodeBase64ToUint8Array(base64) {
  const clean = String(base64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (!clean) return new Uint8Array(0);
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const outputLen = Math.floor((clean.length * 3) / 4) - padding;
  const out = new Uint8Array(outputLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_LOOKUP[clean.charCodeAt(i)];
    const c1 = BASE64_LOOKUP[clean.charCodeAt(i + 1)];
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_LOOKUP[clean.charCodeAt(i + 2)];
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_LOOKUP[clean.charCodeAt(i + 3)];
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < outputLen) out[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < outputLen) out[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < outputLen) out[outIdx++] = triple & 0xff;
  }
  return out;
}

export function splitBase64IntoChunks(base64String, charsPerChunk = BASE64_SLICE_CHAR_LENGTH) {
  if (!base64String) return [];
  const chunks = [];
  for (let i = 0; i < base64String.length; i += charsPerChunk) {
    chunks.push(base64String.slice(i, i + charsPerChunk));
  }
  return chunks;
}

export function validateClientUploadCandidate({ fileName, size, maxFileBytes = DEFAULT_MAX_FILE_BYTES }) {
  const nameCheck = validateSafeFileName(fileName);
  if (!nameCheck.ok) {
    return {
      ok: false,
      messageKey: 'files.errors.invalidFileName',
      reason: nameCheck.reason,
    };
  }
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
    return {
      ok: false,
      messageKey: 'files.errors.invalidFileSize',
    };
  }
  if (size > maxFileBytes) {
    return {
      ok: false,
      messageKey: 'files.errors.fileTooLarge',
    };
  }
  return {
    ok: true,
    fileName: nameCheck.fileName,
    chunkBytes: FILE_CHUNK_BYTES,
  };
}

export function formatByteSize(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '--';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
