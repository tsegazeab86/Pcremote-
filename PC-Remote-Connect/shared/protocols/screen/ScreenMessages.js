import { SCREEN_COMMAND_TYPES } from '../../constants/messageTypes.js';
import { PROTOCOL_VERSION } from '../protocol.js';
import { SCREEN_DEFAULT_SETTINGS, SCREEN_STREAM_STATES } from './ScreenProtocol.js';

export function buildScreenStartCommand(settings = {}) {
  return {
    version: PROTOCOL_VERSION,
    type: SCREEN_COMMAND_TYPES.START,
    payload: {
      resolution: settings.resolution || SCREEN_DEFAULT_SETTINGS.resolution,
      fps: settings.fps ?? SCREEN_DEFAULT_SETTINGS.fps,
      quality: settings.quality || SCREEN_DEFAULT_SETTINGS.quality,
      displayIndex: settings.displayIndex ?? SCREEN_DEFAULT_SETTINGS.displayIndex,
      encoding: settings.encoding || SCREEN_DEFAULT_SETTINGS.encoding,
    },
  };
}

export function buildScreenStopCommand(reason = 'user_stopped') {
  return {
    version: PROTOCOL_VERSION,
    type: SCREEN_COMMAND_TYPES.STOP,
    payload: { reason },
  };
}

export function buildScreenConfigureCommand(settings = {}) {
  return {
    version: PROTOCOL_VERSION,
    type: SCREEN_COMMAND_TYPES.CONFIGURE,
    payload: {
      ...(settings.resolution ? { resolution: settings.resolution } : {}),
      ...(settings.fps !== undefined ? { fps: settings.fps } : {}),
      ...(settings.quality ? { quality: settings.quality } : {}),
      ...(settings.displayIndex !== undefined ? { displayIndex: settings.displayIndex } : {}),
      ...(settings.encoding ? { encoding: settings.encoding } : {}),
    },
  };
}

export function buildScreenStatusPayload(status = {}) {
  return {
    version: PROTOCOL_VERSION,
    type: SCREEN_COMMAND_TYPES.STATUS,
    payload: {
      state: status.state || SCREEN_STREAM_STATES.IDLE,
      active: Boolean(status.active),
      ownerStopAvailable: true,
      supportedEncodings: status.supportedEncodings || ['jpeg', 'webp'],
      displays: Array.isArray(status.displays) ? status.displays : [],
      activeDisplayIndex: status.activeDisplayIndex ?? 0,
      settings: status.settings || { ...SCREEN_DEFAULT_SETTINGS },
      effectiveSettings: status.effectiveSettings || null,
      actualWidth: status.actualWidth ?? null,
      actualHeight: status.actualHeight ?? null,
      measuredFps: status.measuredFps ?? 0,
      framesSent: status.framesSent ?? 0,
      framesDropped: status.framesDropped ?? 0,
      lastFrameBytes: status.lastFrameBytes ?? 0,
      stopReason: status.stopReason ?? null,
      privacyNotice: 'Desktop preview only. Close sensitive windows before sharing.',
      updatedAt: new Date().toISOString(),
    },
  };
}

export function buildScreenFrameMetadata({
  sequence,
  width,
  height,
  encoding = 'jpeg',
  displayIndex = 0,
  timestampMs = Date.now(),
  byteLength = 0,
}) {
  return {
    version: PROTOCOL_VERSION,
    type: SCREEN_COMMAND_TYPES.FRAME,
    payload: {
      sequence,
      width,
      height,
      encoding,
      displayIndex,
      timestampMs,
      byteLength,
    },
  };
}

export function buildScreenErrorPayload({ code, message, recoverable = true }) {
  return {
    version: PROTOCOL_VERSION,
    type: SCREEN_COMMAND_TYPES.ERROR,
    payload: {
      code,
      message,
      recoverable,
    },
  };
}
