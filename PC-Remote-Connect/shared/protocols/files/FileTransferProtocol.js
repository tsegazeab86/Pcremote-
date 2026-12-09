export const DEFAULT_MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MiB default PC transfer cap
export const FILE_CHUNK_BYTES = 8 * 1024; // 8 KiB raw chunk (~11 KiB base64)
export const MAX_TRANSFER_HISTORY = 50;

const WINDOWS_RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

/**
 * Validate and sanitize a single file name cleanly in pure JS (safe on both Node.js and React Native).
 * Blocks directory separators, path traversal, control chars, and Windows reserved device names.
 * @param {string} rawName
 * @returns {{ ok: boolean, fileName?: string, reason?: string }}
 */
export function validateSafeFileName(rawName) {
  if (typeof rawName !== 'string') {
    return { ok: false, reason: 'File name must be a string.' };
  }

  const trimmed = rawName.trim();
  if (!trimmed || trimmed.length > 180) {
    return { ok: false, reason: 'File name length must be 1–180 characters.' };
  }

  if (
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('\0') ||
    /[\x00-\x1f<>:"|?*]/.test(trimmed)
  ) {
    return { ok: false, reason: 'File name contains disallowed path or control characters.' };
  }

  if (trimmed === '.' || trimmed === '..') {
    return { ok: false, reason: 'Relative path entries are disallowed.' };
  }

  const baseName = trimmed.split('.')[0].toUpperCase();
  if (WINDOWS_RESERVED_NAMES.has(baseName)) {
    return { ok: false, reason: 'File name uses a reserved Windows device name.' };
  }

  return { ok: true, fileName: trimmed };
}
