import crypto from 'node:crypto';
import { constantTimeEqualStrings } from '@pc-remote-connect/shared';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a cryptographically random, single-use alphanumeric pairing code (default 8 chars).
 */
export function generatePairingCode(length = 8) {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizePairingCode(code) {
  if (typeof code !== 'string') return '';
  return code.trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function verifyPairingCodeConstantTime(expectedCode, suppliedCode) {
  const expected = normalizePairingCode(expectedCode);
  const supplied = normalizePairingCode(suppliedCode);
  if (!expected || !supplied) return false;
  return constantTimeEqualStrings(expected, supplied);
}
