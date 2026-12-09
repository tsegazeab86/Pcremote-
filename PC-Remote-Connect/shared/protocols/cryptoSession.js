import nacl from 'tweetnacl';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Configure a custom CSPRNG for TweetNaCl (needed in React Native runtimes without global crypto.getRandomValues).
 * @param {(size: number) => Uint8Array} getRandomBytesFn
 */
export function configureCryptoPRNG(getRandomBytesFn) {
  if (typeof getRandomBytesFn !== 'function') {
    throw new Error('configureCryptoPRNG requires a getRandomBytes function');
  }
  nacl.setPRNG((target, n) => {
    const bytes = getRandomBytesFn(n);
    for (let i = 0; i < n; i += 1) {
      target[i] = bytes[i];
    }
  });
}

export function randomBytes(length) {
  return nacl.randomBytes(length);
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function encodeBase64(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('encodeBase64 expects Uint8Array');
  }
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64_CHARS[(triplet >> 18) & 0x3f];
    output += BASE64_CHARS[(triplet >> 12) & 0x3f];
    output += hasB1 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    output += hasB2 ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return output;
}

export function decodeBase64(base64) {
  if (typeof base64 !== 'string') {
    throw new TypeError('decodeBase64 expects string');
  }
  const clean = base64.replace(/[\r\n\s]/g, '');
  if (clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
    throw new Error('Invalid base64 string');
  }

  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const outLength = (clean.length / 4) * 3 - padding;
  const output = new Uint8Array(outLength);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i]);
    const c1 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIdx < outLength) output[outIdx++] = (triplet >> 16) & 0xff;
    if (outIdx < outLength) output[outIdx++] = (triplet >> 8) & 0xff;
    if (outIdx < outLength) output[outIdx++] = triplet & 0xff;
  }

  return output;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

/**
 * Generate an X25519 identity keypair encoded in base64.
 */
export function generateIdentityKeyPair() {
  const pair = nacl.box.keyPair();
  return {
    publicKey: encodeBase64(pair.publicKey),
    secretKey: encodeBase64(pair.secretKey),
  };
}

/**
 * Derive an X25519 + HSalsa20 shared key from peer public key and own secret key.
 */
export function deriveSharedSecret(peerPublicKeyB64, ownSecretKeyB64) {
  const peerPub = decodeBase64(peerPublicKeyB64);
  const ownSec = decodeBase64(ownSecretKeyB64);
  if (peerPub.length !== nacl.box.publicKeyLength || ownSec.length !== nacl.box.secretKeyLength) {
    throw new Error('Invalid X25519 key length');
  }
  return nacl.box.before(peerPub, ownSec);
}

/**
 * Derive a unique 256-bit per-session AEAD key bound to shared secret, client nonce, server nonce, and session ID.
 */
export function deriveSessionKey(sharedSecretBytes, clientNonceB64, serverNonceB64, sessionContext = '') {
  const clientNonce = decodeBase64(clientNonceB64);
  const serverNonce = decodeBase64(serverNonceB64);
  const contextBytes = textEncoder.encode(`pc-remote-connect:v1:${sessionContext}`);
  const digest = nacl.hash(concatBytes(sharedSecretBytes, clientNonce, serverNonce, contextBytes));
  return digest.slice(0, nacl.secretbox.keyLength);
}

/**
 * Compute domain-separated authentication proof verified via constant-time comparison.
 */
export function computeAuthProof(sessionKeyBytes, roleLabel, challengeNonceB64) {
  const roleBytes = textEncoder.encode(`auth-proof:${roleLabel}:`);
  const challengeBytes = decodeBase64(challengeNonceB64);
  const digest = nacl.hash(concatBytes(sessionKeyBytes, roleBytes, challengeBytes));
  return encodeBase64(digest.slice(0, 32));
}

export function verifyAuthProof(sessionKeyBytes, roleLabel, challengeNonceB64, candidateProofB64) {
  try {
    const expected = decodeBase64(computeAuthProof(sessionKeyBytes, roleLabel, challengeNonceB64));
    const candidate = decodeBase64(candidateProofB64);
    if (expected.length !== candidate.length) return false;
    return nacl.verify(expected, candidate);
  } catch {
    return false;
  }
}

/**
 * Constant-time string comparison using NaCl verify on fixed-digest or equal-length bytes.
 */
export function constantTimeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ha = nacl.hash(textEncoder.encode(a));
  const hb = nacl.hash(textEncoder.encode(b));
  return nacl.verify(ha, hb) && a.length === b.length;
}

/**
 * Encrypt an arbitrary JSON-serializable envelope with XSalsa20-Poly1305 AEAD and monotonic sequence number.
 */
export function encryptSessionMessage(sessionKeyBytes, seq, payloadObj) {
  const nonce = randomBytes(nacl.secretbox.nonceLength);
  const plaintext = textEncoder.encode(
    JSON.stringify({
      seq,
      ts: Date.now(),
      data: payloadObj,
    })
  );
  const boxed = nacl.secretbox(plaintext, nonce, sessionKeyBytes);
  return {
    v: 1,
    n: encodeBase64(nonce),
    c: encodeBase64(boxed),
  };
}

/**
 * Decrypt and verify XSalsa20-Poly1305 AEAD envelope and enforce strictly increasing sequence number.
 */
export function decryptSessionMessage(sessionKeyBytes, encryptedPayload, lastSeenSeq = 0) {
  if (!encryptedPayload || encryptedPayload.v !== 1) {
    return { ok: false, reason: 'Invalid encrypted payload version' };
  }

  let nonce;
  let boxed;
  try {
    nonce = decodeBase64(encryptedPayload.n);
    boxed = decodeBase64(encryptedPayload.c);
  } catch {
    return { ok: false, reason: 'Malformed base64 encrypted payload' };
  }

  if (nonce.length !== nacl.secretbox.nonceLength) {
    return { ok: false, reason: 'Invalid AEAD nonce length' };
  }

  const opened = nacl.secretbox.open(boxed, nonce, sessionKeyBytes);
  if (!opened) {
    return { ok: false, reason: 'AEAD authentication failed' };
  }

  try {
    const parsed = JSON.parse(textDecoder.decode(opened));
    if (
      typeof parsed?.seq !== 'number' ||
      !Number.isInteger(parsed.seq) ||
      parsed.seq <= lastSeenSeq
    ) {
      return { ok: false, reason: 'Replay or out-of-order sequence detected' };
    }
    return {
      ok: true,
      seq: parsed.seq,
      data: parsed.data,
    };
  } catch {
    return { ok: false, reason: 'Invalid decrypted JSON frame' };
  }
}
