import sharp from 'sharp';
import {
  ERROR_CODES,
  SCREEN_ENCODINGS,
  SCREEN_MAX_FRAME_BYTES,
} from '@pc-remote-connect/shared';

/**
 * Asynchronous non-blocking screen frame encoder backed by libjpeg-turbo / libwebp (`sharp`).
 * Enforces single-frame concurrency guard and strict compressed frame byte ceiling.
 */
export class ScreenEncoder {
  constructor(options = {}) {
    this.customEncode = options.encodeFrame || null;
    this.encodingInFlight = false;
  }

  isBusy() {
    return this.encodingInFlight;
  }

  async encodeFrame({
    rawRgba,
    width,
    height,
    channels = 4,
    encoding = SCREEN_ENCODINGS.JPEG,
    quality = 68,
    encodedBytes,
  }) {
    if (this.encodingInFlight) {
      return {
        ok: false,
        dropped: true,
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Encoder busy; dropped frame to keep latency low.',
      };
    }

    if (encoding !== SCREEN_ENCODINGS.JPEG && encoding !== SCREEN_ENCODINGS.WEBP) {
      return {
        ok: false,
        code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
        message: `Unsupported screen encoding: ${encoding}`,
      };
    }

    this.encodingInFlight = true;
    try {
      let buffer;
      if (encodedBytes && (Buffer.isBuffer(encodedBytes) || encodedBytes instanceof Uint8Array)) {
        buffer = Buffer.from(encodedBytes);
      } else if (typeof this.customEncode === 'function') {
        buffer = Buffer.from(
          await this.customEncode({ rawRgba, width, height, channels, encoding, quality })
        );
      } else {
        let pipeline = sharp(rawRgba, {
          raw: {
            width,
            height,
            channels,
          },
        });

        if (encoding === SCREEN_ENCODINGS.WEBP) {
          pipeline = pipeline.webp({ quality, effort: 2 });
        } else {
          pipeline = pipeline.jpeg({ quality, mozjpeg: false, progressive: false });
        }
        buffer = await pipeline.toBuffer();
      }

      if (!buffer || buffer.length === 0) {
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: 'Encoder produced empty image output.',
        };
      }

      if (buffer.length > SCREEN_MAX_FRAME_BYTES) {
        return {
          ok: false,
          code: ERROR_CODES.MESSAGE_TOO_LARGE,
          message: `Encoded frame (${buffer.length} bytes) exceeds ${SCREEN_MAX_FRAME_BYTES}-byte limit.`,
        };
      }

      return {
        ok: true,
        encoding,
        width,
        height,
        frameBytes: buffer,
        byteLength: buffer.length,
      };
    } catch (err) {
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        message: err instanceof Error ? err.message : 'Screen frame encoding failed.',
      };
    } finally {
      this.encodingInFlight = false;
    }
  }
}
