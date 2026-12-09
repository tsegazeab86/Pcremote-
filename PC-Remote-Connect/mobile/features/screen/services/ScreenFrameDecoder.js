import {
  SCREEN_ENCODINGS,
  decodeEncryptedScreenFrame,
  encodeBase64,
  validateScreenFrameMetadata,
} from '@pc-remote-connect/shared';

/**
 * Decodes AEAD-encrypted binary SCRN frames in memory without persisting anything to disk.
 * Rejects tampered, oversized, or out-of-order frames and updates monotonic sequence tracking.
 */
export function createScreenFrameDecoder() {
  let lastSeenSequence = 0;

  return {
    reset() {
      lastSeenSequence = 0;
    },

    getLastSequence() {
      return lastSeenSequence;
    },

    decode({ rawFrame, sessionKey, receivedAtMs = Date.now() }) {
      const decoded = decodeEncryptedScreenFrame({
        sessionKey,
        rawFrame,
        lastSeenSequence,
      });

      if (!decoded.ok) {
        return {
          ok: false,
          stale: Boolean(decoded.stale),
          reason: decoded.reason || 'Frame decode failed',
        };
      }

      const metaCheck = validateScreenFrameMetadata({
        sequence: decoded.sequence,
        width: decoded.width,
        height: decoded.height,
        encoding: decoded.encoding,
        displayIndex: decoded.displayIndex,
        timestampMs: decoded.timestampMs,
        byteLength: decoded.byteLength,
      });

      if (!metaCheck.success) {
        return {
          ok: false,
          stale: false,
          reason: 'Invalid frame metadata',
        };
      }

      lastSeenSequence = decoded.sequence;

      const mime = decoded.encoding === SCREEN_ENCODINGS.WEBP ? 'image/webp' : 'image/jpeg';
      const uri = `data:${mime};base64,${encodeBase64(decoded.frameBytes)}`;

      // Compute latency only when sender/receiver clocks are reasonably synchronized
      const rawDelta = receivedAtMs - decoded.timestampMs;
      const latencyMs = rawDelta >= 0 && rawDelta <= 10000 ? Math.round(rawDelta) : null;

      return {
        ok: true,
        frame: {
          uri,
          sequence: decoded.sequence,
          width: decoded.width,
          height: decoded.height,
          encoding: decoded.encoding,
          displayIndex: decoded.displayIndex,
          byteLength: decoded.byteLength,
          timestampMs: decoded.timestampMs,
          receivedAtMs,
          latencyMs,
        },
      };
    },
  };
}
