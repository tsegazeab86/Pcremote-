import {
  ERROR_CODES,
  SCREEN_MAX_BUFFERED_BYTES,
  encodeEncryptedScreenFrame,
  resolveEffectiveStreamSettings,
} from '@pc-remote-connect/shared';

/**
 * Non-blocking adaptive capture -> encode -> AEAD encrypt -> WebSocket binary streaming loop.
 * Enforces WebSocket backpressure dropping so latency never builds up.
 */
export class ScreenStreamManager {
  constructor({ captureService, encoder, maxBufferedBytes = SCREEN_MAX_BUFFERED_BYTES } = {}) {
    this.captureService = captureService;
    this.encoder = encoder;
    this.maxBufferedBytes = maxBufferedBytes;

    this.running = false;
    this.timer = null;
    this.session = null;
    this.requestedSettings = {};
    this.effectiveSettings = resolveEffectiveStreamSettings({});
    this.sequence = 0;

    this.framesSent = 0;
    this.framesDropped = 0;
    this.actualWidth = null;
    this.actualHeight = null;
    this.lastFrameBytes = 0;
    this.consecutiveErrors = 0;
    this.congestedTicks = 0;
    this.sentTimestamps = [];

    this.onStreamError = null;
    this.onMetricsUpdate = null;
  }

  getStats() {
    const now = Date.now();
    this.sentTimestamps = this.sentTimestamps.filter((ts) => now - ts <= 1000);
    return {
      running: this.running,
      framesSent: this.framesSent,
      framesDropped: this.framesDropped,
      measuredFps: this.running ? this.sentTimestamps.length : 0,
      actualWidth: this.actualWidth,
      actualHeight: this.actualHeight,
      lastFrameBytes: this.lastFrameBytes,
    };
  }

  updateSettings(newSettings) {
    this.requestedSettings = { ...this.requestedSettings, ...newSettings };
    this.effectiveSettings = resolveEffectiveStreamSettings(this.requestedSettings, {
      congested: this.congestedTicks > 2,
    });
    return this.effectiveSettings;
  }

  async start({ session, settings, onStreamError, onMetricsUpdate }) {
    await this.stop();

    this.session = session;
    this.requestedSettings = { ...settings };
    this.effectiveSettings = resolveEffectiveStreamSettings(this.requestedSettings);
    this.onStreamError = onStreamError || (() => {});
    this.onMetricsUpdate = onMetricsUpdate || (() => {});

    this.sequence = 0;
    this.framesSent = 0;
    this.framesDropped = 0;
    this.actualWidth = null;
    this.actualHeight = null;
    this.lastFrameBytes = 0;
    this.consecutiveErrors = 0;
    this.congestedTicks = 0;
    this.sentTimestamps = [];

    // Probe capture once synchronously/explicitly before confirming stream active
    const probe = await this.captureService.captureFrame({
      displayIndex: this.effectiveSettings.displayIndex,
      maxWidth: this.effectiveSettings.maxWidth,
      maxHeight: this.effectiveSettings.maxHeight,
    });

    if (!probe?.ok) {
      return {
        ok: false,
        code: probe?.code || ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
        message: probe?.message || 'Unable to capture Windows desktop display.',
      };
    }

    this.running = true;
    await this.processCapturedFrame(probe);
    this.scheduleNextTick();

    return {
      ok: true,
      effectiveSettings: this.effectiveSettings,
    };
  }

  scheduleNextTick() {
    if (!this.running) return;
    const intervalMs = Math.max(33, Math.round(1000 / Math.max(5, this.effectiveSettings.fps || 15)));
    this.timer = setTimeout(() => {
      this.tick().catch(() => {});
    }, intervalMs);
  }

  async tick() {
    if (!this.running || !this.session || this.session.revoked) {
      await this.stop();
      return;
    }

    const ws = this.session.connectionRef;
    if (!ws || ws.readyState !== 1) {
      await this.stop();
      return;
    }

    // Backpressure protection: drop frames cleanly if socket write queue is saturated or encoder is busy
    if ((ws.bufferedAmount || 0) > this.maxBufferedBytes || this.encoder.isBusy()) {
      this.framesDropped += 1;
      this.congestedTicks += 1;
      this.effectiveSettings = resolveEffectiveStreamSettings(this.requestedSettings, {
        congested: this.congestedTicks > 2,
      });
      this.onMetricsUpdate?.(this.effectiveSettings);
      this.scheduleNextTick();
      return;
    }

    if (this.congestedTicks > 0) {
      this.congestedTicks -= 1;
      if (this.congestedTicks === 0) {
        this.effectiveSettings = resolveEffectiveStreamSettings(this.requestedSettings, {
          congested: false,
        });
        this.onMetricsUpdate?.(this.effectiveSettings);
      }
    }

    const capture = await this.captureService.captureFrame({
      displayIndex: this.effectiveSettings.displayIndex,
      maxWidth: this.effectiveSettings.maxWidth,
      maxHeight: this.effectiveSettings.maxHeight,
    });

    if (!this.running) return;

    if (!capture?.ok) {
      this.consecutiveErrors += 1;
      const fatal =
        this.consecutiveErrors >= 3 ||
        capture?.code === ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE ||
        capture?.code === ERROR_CODES.PERMISSION_DENIED;
      await this.onStreamError?.({
        code: capture?.code || ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
        message: capture?.message || 'Screen capture failed.',
        fatal,
      });
      if (!fatal && this.running) {
        this.scheduleNextTick();
      }
      return;
    }

    this.consecutiveErrors = 0;
    await this.processCapturedFrame(capture);

    if (this.running) {
      this.scheduleNextTick();
    }
  }

  async processCapturedFrame(capture) {
    if (!this.running || !this.session || this.session.revoked) return;
    const ws = this.session.connectionRef;
    if (!ws || ws.readyState !== 1) return;

    const encoded = await this.encoder.encodeFrame({
      rawRgba: capture.rawRgba,
      width: capture.width,
      height: capture.height,
      channels: capture.channels || 4,
      encoding: this.effectiveSettings.encoding,
      quality: this.effectiveSettings.encoderQuality,
      encodedBytes: capture.encodedBytes,
    });

    if (!encoded.ok) {
      if (encoded.dropped) {
        this.framesDropped += 1;
      } else {
        await this.onStreamError?.({
          code: encoded.code || ERROR_CODES.UNKNOWN_ERROR,
          message: encoded.message || 'Frame encoding failed.',
          fatal: false,
        });
      }
      return;
    }

    if (!this.running || !this.session || this.session.revoked || ws.readyState !== 1) return;

    this.sequence += 1;
    const packet = encodeEncryptedScreenFrame({
      sessionKey: this.session.sessionKey,
      sequence: this.sequence,
      width: encoded.width,
      height: encoded.height,
      displayIndex: capture.displayIndex ?? this.effectiveSettings.displayIndex ?? 0,
      encoding: encoded.encoding,
      timestampMs: capture.capturedAtMs || Date.now(),
      frameBytes: encoded.frameBytes,
    });

    try {
      ws.send(Buffer.from(packet), { binary: true });
      this.framesSent += 1;
      this.actualWidth = encoded.width;
      this.actualHeight = encoded.height;
      this.lastFrameBytes = encoded.byteLength;
      this.sentTimestamps.push(Date.now());
    } catch {
      this.framesDropped += 1;
    }
  }

  async stop() {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.session = null;
    this.sentTimestamps = [];
  }
}
