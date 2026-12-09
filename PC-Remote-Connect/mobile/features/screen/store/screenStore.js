import { create } from 'zustand';
import {
  ERROR_CODES,
  SCREEN_DEFAULT_SETTINGS,
  SCREEN_STREAM_STATES,
  validateScreenSettings,
} from '@pc-remote-connect/shared';
import { defaultScreenStreamService } from '../services/ScreenStreamService.js';

export function createScreenStore(streamService = defaultScreenStreamService) {
  return create((set, get) => {
    let startTimeoutTimer = null;
    let receivedFrameTimestamps = [];

    function clearStartTimer() {
      if (startTimeoutTimer) {
        clearTimeout(startTimeoutTimer);
        startTimeoutTimer = null;
      }
    }

    streamService.subscribe((ev) => {
      if (ev.type === 'FRAME') {
        clearStartTimer();
        const now = Date.now();
        receivedFrameTimestamps = receivedFrameTimestamps.filter((ts) => now - ts <= 1000);
        receivedFrameTimestamps.push(now);

        const prevUri = get().currentFrame?.uri || null;
        set({
          streamState: SCREEN_STREAM_STATES.STREAMING,
          active: true,
          currentFrame: ev.frame,
          previousFrameUri: prevUri,
          metrics: {
            ...get().metrics,
            actualWidth: ev.frame.width,
            actualHeight: ev.frame.height,
            measuredFps: receivedFrameTimestamps.length,
            framesReceived: get().metrics.framesReceived + 1,
            lastFrameBytes: ev.frame.byteLength,
            latencyMs: ev.frame.latencyMs,
          },
          error: null,
        });
        return;
      }

      if (ev.type === 'STATUS') {
        const s = ev.status;
        if (s.active) {
          clearStartTimer();
        }
        set({
          streamState: s.state,
          active: Boolean(s.active),
          displays: Array.isArray(s.displays) ? s.displays : [],
          effectiveSettings: s.effectiveSettings || null,
          stopReason: s.stopReason || null,
          currentFrame: s.active ? get().currentFrame : null,
          previousFrameUri: s.active ? get().previousFrameUri : null,
          metrics: {
            ...get().metrics,
            actualWidth: s.actualWidth ?? get().metrics.actualWidth,
            actualHeight: s.actualHeight ?? get().metrics.actualHeight,
            framesSent: s.framesSent ?? get().metrics.framesSent,
            framesDropped: s.framesDropped ?? get().metrics.framesDropped,
          },
        });
        if (!s.active) {
          receivedFrameTimestamps = [];
        }
        return;
      }

      if (ev.type === 'ERROR') {
        clearStartTimer();
        set({
          streamState: ev.recoverable ? get().streamState : SCREEN_STREAM_STATES.ERROR,
          active: ev.recoverable ? get().active : false,
          currentFrame: ev.recoverable ? get().currentFrame : null,
          previousFrameUri: ev.recoverable ? get().previousFrameUri : null,
          error: {
            code: ev.code,
            message: ev.message,
            messageKey: ev.messageKey,
          },
        });
        return;
      }

      if (ev.type === 'DECODE_ERROR') {
        set({
          metrics: {
            ...get().metrics,
            decodeErrors: get().metrics.decodeErrors + 1,
          },
        });
        return;
      }

      if (ev.type === 'LINK_LOST') {
        clearStartTimer();
        receivedFrameTimestamps = [];
        set({
          streamState: SCREEN_STREAM_STATES.IDLE,
          active: false,
          currentFrame: null,
          previousFrameUri: null,
          stopReason: ev.reason || 'connection_lost',
          fullScreen: false,
          landscapeLocked: false,
          error: {
            code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
            messageKey: ev.messageKey || 'screen.errors.connectionLost',
          },
        });
        return;
      }

      if (ev.type === 'RECONNECTED') {
        clearStartTimer();
        receivedFrameTimestamps = [];
        // Never silently restart streaming after connection drop; sync status cleanly only
        set({
          streamState: SCREEN_STREAM_STATES.IDLE,
          active: false,
          currentFrame: null,
          previousFrameUri: null,
          error: null,
        });
        streamService.requestStatus().catch(() => {});
      }
    });

    return {
      streamState: SCREEN_STREAM_STATES.IDLE,
      active: false,
      settings: { ...SCREEN_DEFAULT_SETTINGS },
      effectiveSettings: null,
      displays: [],
      currentFrame: null,
      previousFrameUri: null,
      metrics: {
        actualWidth: null,
        actualHeight: null,
        measuredFps: 0,
        framesReceived: 0,
        framesSent: 0,
        framesDropped: 0,
        decodeErrors: 0,
        lastFrameBytes: 0,
        latencyMs: null,
      },
      fullScreen: false,
      landscapeLocked: false,
      stopReason: null,
      error: null,

      requestStatus: async () => {
        return streamService.requestStatus();
      },

      startPreview: async (overrideSettings = {}) => {
        const currentState = get().streamState;
        if (
          currentState === SCREEN_STREAM_STATES.STARTING ||
          currentState === SCREEN_STREAM_STATES.STREAMING
        ) {
          return { ok: true, alreadyActive: true };
        }

        const merged = { ...get().settings, ...overrideSettings };
        const valid = validateScreenSettings(merged);
        if (!valid.success) {
          set({
            error: {
              code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
              messageKey: 'screen.errors.invalidSettings',
            },
          });
          return { ok: false, code: ERROR_CODES.INVALID_MESSAGE_FORMAT };
        }

        receivedFrameTimestamps = [];
        clearStartTimer();
        set({
          settings: valid.data,
          streamState: SCREEN_STREAM_STATES.STARTING,
          active: false,
          currentFrame: null,
          previousFrameUri: null,
          stopReason: null,
          error: null,
          metrics: {
            actualWidth: null,
            actualHeight: null,
            measuredFps: 0,
            framesReceived: 0,
            framesSent: 0,
            framesDropped: 0,
            decodeErrors: 0,
            lastFrameBytes: 0,
            latencyMs: null,
          },
        });

        startTimeoutTimer = setTimeout(() => {
          if (get().streamState === SCREEN_STREAM_STATES.STARTING && !get().currentFrame) {
            set({
              streamState: SCREEN_STREAM_STATES.ERROR,
              active: false,
              error: {
                code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
                messageKey: 'screen.errors.streamTimeout',
              },
            });
            streamService.stopPreview('start_timeout').catch(() => {});
          }
        }, 8000);

        const res = await streamService.startPreview(valid.data);
        if (!res.ok) {
          clearStartTimer();
          set({
            streamState: SCREEN_STREAM_STATES.ERROR,
            active: false,
            error: {
              code: res.code || ERROR_CODES.TRANSPORT_UNAVAILABLE,
              message: res.message,
              messageKey: res.messageKey || 'screen.errors.streamFailed',
            },
          });
          return res;
        }
        return res;
      },

      stopPreview: async (reason = 'user_stopped') => {
        clearStartTimer();
        receivedFrameTimestamps = [];
        set({
          streamState: SCREEN_STREAM_STATES.STOPPING,
          active: false,
          currentFrame: null,
          previousFrameUri: null,
          fullScreen: false,
          landscapeLocked: false,
        });
        const res = await streamService.stopPreview(reason);
        set({
          streamState: SCREEN_STREAM_STATES.IDLE,
          active: false,
          stopReason: reason,
          metrics: {
            ...get().metrics,
            measuredFps: 0,
          },
        });
        return res;
      },

      updateSettings: async (partial) => {
        const merged = { ...get().settings, ...partial };
        const valid = validateScreenSettings(merged);
        if (!valid.success) {
          set({
            error: {
              code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
              messageKey: 'screen.errors.invalidSettings',
            },
          });
          return { ok: false, code: ERROR_CODES.INVALID_MESSAGE_FORMAT };
        }

        set({ settings: valid.data, error: null });

        if (
          get().streamState === SCREEN_STREAM_STATES.STREAMING ||
          get().streamState === SCREEN_STREAM_STATES.STARTING
        ) {
          return streamService.configureStream(partial);
        }
        return { ok: true };
      },

      setFullScreen: (value) => {
        set({ fullScreen: Boolean(value) });
      },

      setLandscapeLocked: (value) => {
        set({ landscapeLocked: Boolean(value) });
      },

      clearError: () => {
        set({
          error: null,
          streamState: get().active ? SCREEN_STREAM_STATES.STREAMING : SCREEN_STREAM_STATES.IDLE,
        });
      },

      resetOnDisconnect: () => {
        clearStartTimer();
        receivedFrameTimestamps = [];
        streamService.resetDecoder();
        set({
          streamState: SCREEN_STREAM_STATES.IDLE,
          active: false,
          currentFrame: null,
          previousFrameUri: null,
          fullScreen: false,
          landscapeLocked: false,
          metrics: {
            actualWidth: null,
            actualHeight: null,
            measuredFps: 0,
            framesReceived: 0,
            framesSent: 0,
            framesDropped: 0,
            decodeErrors: 0,
            lastFrameBytes: 0,
            latencyMs: null,
          },
        });
      },
    };
  });
}

export const useScreenStore = createScreenStore();
