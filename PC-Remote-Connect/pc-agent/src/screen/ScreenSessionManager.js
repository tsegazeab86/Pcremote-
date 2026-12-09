import {
  ERROR_CODES,
  SCREEN_COMMAND_TYPES,
  SCREEN_DEFAULT_SETTINGS,
  SCREEN_STREAM_STATES,
  buildScreenStatusPayload,
  resolveEffectiveStreamSettings,
  validateScreenControlCommand,
  validateScreenSettings,
} from '@pc-remote-connect/shared';
import { createLogger, recordSecurityEvent } from '../utils/logger.js';

const logger = createLogger('screen-session');

/**
 * Authorizes, coordinates, and tracks active Windows screen-sharing sessions.
 * Prevents duplicate concurrent capture streams and lets the PC owner terminate sharing independently.
 */
export class ScreenSessionManager {
  constructor({
    permissions,
    captureService,
    streamManager,
    onStateChange = () => {},
  }) {
    this.permissions = permissions;
    this.captureService = captureService;
    this.streamManager = streamManager;
    this.onStateChange = onStateChange;

    this.state = SCREEN_STREAM_STATES.IDLE;
    this.activeSessionId = null;
    this.activeDeviceId = null;
    this.activeDeviceName = null;
    this.settings = { ...SCREEN_DEFAULT_SETTINGS };
    this.effectiveSettings = resolveEffectiveStreamSettings(this.settings);
    this.stopReason = null;
    this.startedAt = null;
    this.subscribers = new Set();
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  notify() {
    for (const cb of this.subscribers) {
      try {
        cb(this.getStatusSnapshot());
      } catch {
        // Ignore UI subscriber error
      }
    }
    this.onStateChange();
  }

  getStatusSnapshot() {
    const caps = this.permissions.getCapabilitySummary();
    const displays = caps.supported ? this.captureService.listDisplays() : [];
    const stats = this.streamManager.getStats();

    return buildScreenStatusPayload({
      state: this.state,
      active: this.state === SCREEN_STREAM_STATES.STREAMING || this.state === SCREEN_STREAM_STATES.STARTING,
      supportedEncodings: caps.supportedEncodings,
      displays,
      activeDisplayIndex: this.effectiveSettings?.displayIndex ?? this.settings.displayIndex ?? 0,
      settings: this.settings,
      effectiveSettings: this.effectiveSettings,
      actualWidth: stats.actualWidth,
      actualHeight: stats.actualHeight,
      measuredFps: stats.measuredFps,
      framesSent: stats.framesSent,
      framesDropped: stats.framesDropped,
      lastFrameBytes: stats.lastFrameBytes,
      stopReason: this.stopReason,
    }).payload;
  }

  getAdminSummary() {
    const status = this.getStatusSnapshot();
    const caps = this.permissions.getCapabilitySummary();
    return {
      ...status,
      supported: caps.supported,
      unavailableReason: caps.reason,
      activeSessionId: this.activeSessionId,
      activeDeviceId: this.activeDeviceId,
      activeDeviceName: this.activeDeviceName,
      startedAt: this.startedAt,
    };
  }

  async handleControlCommand({ command, session, sendEncrypted, sendScreenError }) {
    const parsed = validateScreenControlCommand(command);
    if (!parsed.success) {
      await sendScreenError(
        ERROR_CODES.INVALID_MESSAGE_FORMAT,
        'Invalid screen control command payload.',
        true
      );
      return { ok: false, code: ERROR_CODES.INVALID_MESSAGE_FORMAT };
    }

    const { type, payload } = parsed.data;

    if (type === SCREEN_COMMAND_TYPES.STATUS) {
      const status = this.getStatusSnapshot();
      await sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, status);
      return { ok: true, status };
    }

    if (type === SCREEN_COMMAND_TYPES.STOP) {
      if (this.activeSessionId && this.activeSessionId !== session.sessionId) {
        await sendScreenError(
          ERROR_CODES.UNAUTHORIZED,
          'Only the active viewer session can stop this stream remotely.',
          true
        );
        return { ok: false, code: ERROR_CODES.UNAUTHORIZED };
      }
      await this.stopStream(payload?.reason || 'stopped_by_mobile');
      const status = this.getStatusSnapshot();
      await sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, status);
      return { ok: true, status };
    }

    // START & CONFIGURE require full Wi-Fi trust + host capture capability authorization
    const auth = this.permissions.authorizeStreamRequest(session);
    if (!auth.ok) {
      recordSecurityEvent({
        level: 'warn',
        type: 'SCREEN_STREAM_DENIED',
        message: auth.message,
        meta: { deviceId: session?.deviceId || 'unknown', code: auth.code },
      });
      await sendScreenError(auth.code, auth.message, false);
      return { ok: false, code: auth.code };
    }

    if (type === SCREEN_COMMAND_TYPES.CONFIGURE) {
      const merged = { ...this.settings, ...payload };
      const validSettings = validateScreenSettings(merged);
      if (!validSettings.success) {
        await sendScreenError(ERROR_CODES.INVALID_MESSAGE_FORMAT, 'Unsupported screen stream setting.', true);
        return { ok: false, code: ERROR_CODES.INVALID_MESSAGE_FORMAT };
      }

      if (this.activeSessionId && this.activeSessionId !== session.sessionId) {
        await sendScreenError(
          ERROR_CODES.RATE_LIMITED,
          'Another device is currently viewing this PC screen.',
          true
        );
        return { ok: false, code: ERROR_CODES.RATE_LIMITED };
      }

      this.settings = validSettings.data;
      this.effectiveSettings = this.streamManager.updateSettings(this.settings);
      this.notify();
      const status = this.getStatusSnapshot();
      await sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, status);
      return { ok: true, status };
    }

    if (type === SCREEN_COMMAND_TYPES.START) {
      const validSettings = validateScreenSettings({ ...this.settings, ...payload });
      if (!validSettings.success) {
        await sendScreenError(ERROR_CODES.INVALID_MESSAGE_FORMAT, 'Invalid screen start settings.', true);
        return { ok: false, code: ERROR_CODES.INVALID_MESSAGE_FORMAT };
      }

      // Prevent duplicate concurrent streams from a second connection
      if (
        this.activeSessionId &&
        this.activeSessionId !== session.sessionId &&
        this.state === SCREEN_STREAM_STATES.STREAMING
      ) {
        await sendScreenError(
          ERROR_CODES.RATE_LIMITED,
          'A live screen preview session is already active.',
          true
        );
        return { ok: false, code: ERROR_CODES.RATE_LIMITED };
      }

      if (this.activeSessionId === session.sessionId && this.state === SCREEN_STREAM_STATES.STREAMING) {
        this.settings = validSettings.data;
        this.effectiveSettings = this.streamManager.updateSettings(this.settings);
        const status = this.getStatusSnapshot();
        await sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, status);
        return { ok: true, status };
      }

      await this.stopStream('restarting');

      this.state = SCREEN_STREAM_STATES.STARTING;
      this.activeSessionId = session.sessionId;
      this.activeDeviceId = session.deviceId;
      this.activeDeviceName = session.deviceName || 'Android Controller';
      this.settings = validSettings.data;
      this.stopReason = null;
      this.startedAt = new Date().toISOString();
      this.notify();

      const startRes = await this.streamManager.start({
        session,
        settings: this.settings,
        onStreamError: async ({ code, message, fatal }) => {
          await sendScreenError(code, message, !fatal);
          if (fatal) {
            await this.stopStream('capture_error', { errorState: true });
            await sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, this.getStatusSnapshot());
          }
        },
        onMetricsUpdate: (effective) => {
          this.effectiveSettings = effective;
          this.notify();
          sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, this.getStatusSnapshot()).catch(() => {});
        },
      });

      if (!startRes.ok) {
        this.state = SCREEN_STREAM_STATES.ERROR;
        this.activeSessionId = null;
        this.activeDeviceId = null;
        this.activeDeviceName = null;
        this.startedAt = null;
        this.stopReason = startRes.code || 'start_failed';
        this.notify();
        await sendScreenError(
          startRes.code || ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
          startRes.message || 'Unable to start Windows screen capture.',
          false
        );
        return { ok: false, code: startRes.code };
      }

      this.state = SCREEN_STREAM_STATES.STREAMING;
      this.effectiveSettings = startRes.effectiveSettings;
      recordSecurityEvent({
        level: 'info',
        type: 'SCREEN_SHARING_STARTED',
        message: `Live screen preview started for ${this.activeDeviceName}`,
        meta: { deviceId: session.deviceId, sessionId: session.sessionId },
      });
      logger.info('Live screen preview started', {
        deviceId: session.deviceId,
        resolution: this.effectiveSettings.effectiveResolution,
        fps: this.effectiveSettings.fps,
      });

      this.notify();
      const status = this.getStatusSnapshot();
      await sendEncrypted(SCREEN_COMMAND_TYPES.STATUS, status);
      return { ok: true, status };
    }

    return { ok: false, code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE };
  }

  async stopStream(reason = 'stopped_by_owner', { errorState = false, notifyClient = null } = {}) {
    const wasActive =
      this.activeSessionId !== null ||
      this.state === SCREEN_STREAM_STATES.STREAMING ||
      this.state === SCREEN_STREAM_STATES.STARTING;

    this.state = errorState ? SCREEN_STREAM_STATES.ERROR : SCREEN_STREAM_STATES.IDLE;
    this.stopReason = wasActive ? reason : this.stopReason;
    this.activeSessionId = null;
    this.activeDeviceId = null;
    this.activeDeviceName = null;
    this.startedAt = null;

    await this.streamManager.stop();
    this.captureService.releaseResources();

    if (wasActive) {
      recordSecurityEvent({
        level: 'info',
        type: 'SCREEN_SHARING_STOPPED',
        message: `Live screen preview stopped (${reason})`,
      });
      logger.info('Live screen preview stopped', { reason });
    }

    if (typeof notifyClient === 'function') {
      try {
        await notifyClient(this.getStatusSnapshot());
      } catch {
        // Ignore notify error during close
      }
    }

    this.notify();
    return wasActive;
  }

  async handleSessionEnded(sessionId, reason = 'session_ended') {
    if (this.activeSessionId && this.activeSessionId === sessionId) {
      await this.stopStream(reason);
      return true;
    }
    return false;
  }
}
