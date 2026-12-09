import {
  ERROR_CODES,
  SCREEN_COMMAND_TYPES,
  buildScreenConfigureCommand,
  buildScreenStartCommand,
  buildScreenStopCommand,
  validateScreenErrorPayload,
  validateScreenStatusPayload,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';
import { createScreenFrameDecoder } from './ScreenFrameDecoder.js';

export function createScreenStreamService(connectionManager = defaultConnectionManager) {
  const decoder = createScreenFrameDecoder();

  function mapErrorCodeToMessageKey(code) {
    switch (code) {
      case ERROR_CODES.SCREEN_WIFI_REQUIRED:
        return 'screen.errors.wifiRequired';
      case ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE:
        return 'screen.errors.captureUnavailable';
      case ERROR_CODES.PERMISSION_DENIED:
        return 'screen.errors.permissionDenied';
      case ERROR_CODES.UNAUTHORIZED:
      case ERROR_CODES.PAIRING_REQUIRED:
        return 'screen.errors.unauthorized';
      case ERROR_CODES.RATE_LIMITED:
        return 'screen.errors.streamBusy';
      case ERROR_CODES.MESSAGE_TOO_LARGE:
        return 'screen.errors.frameTooLarge';
      default:
        return 'screen.errors.streamFailed';
    }
  }

  return {
    decoder,

    resetDecoder() {
      decoder.reset();
    },

    async startPreview(settings) {
      decoder.reset();
      const cmd = buildScreenStartCommand(settings);
      return connectionManager.sendScreenControl(cmd);
    },

    async stopPreview(reason = 'user_stopped') {
      decoder.reset();
      const cmd = buildScreenStopCommand(reason);
      return connectionManager.sendScreenControl(cmd);
    },

    async configureStream(partialSettings) {
      const cmd = buildScreenConfigureCommand(partialSettings);
      return connectionManager.sendScreenControl(cmd);
    },

    async requestStatus() {
      return connectionManager.sendScreenControl({
        type: SCREEN_COMMAND_TYPES.STATUS,
        payload: {},
      });
    },

    subscribe(onEvent) {
      return connectionManager.subscribe((ev) => {
        if (ev.type === 'SCREEN_FRAME_BINARY') {
          const decoded = decoder.decode({
            rawFrame: ev.rawFrame,
            sessionKey: ev.sessionKey,
            receivedAtMs: ev.receivedAtMs,
          });
          if (decoded.ok) {
            onEvent({ type: 'FRAME', frame: decoded.frame });
          } else if (!decoded.stale) {
            onEvent({
              type: 'DECODE_ERROR',
              message: decoded.reason,
              messageKey: 'screen.errors.decodeFailed',
            });
          }
          return;
        }

        if (ev.type === 'SCREEN_CONTROL' && ev.data?.type === SCREEN_COMMAND_TYPES.STATUS) {
          const valid = validateScreenStatusPayload(ev.data.payload);
          if (valid.success) {
            if (!valid.data.active) {
              decoder.reset();
            }
            onEvent({ type: 'STATUS', status: valid.data });
          }
          return;
        }

        if (ev.type === 'SCREEN_ERROR' && ev.data) {
          const validErr = validateScreenErrorPayload(ev.data);
          if (validErr.success) {
            onEvent({
              type: 'ERROR',
              code: validErr.data.code,
              message: validErr.data.message,
              recoverable: validErr.data.recoverable,
              messageKey: mapErrorCodeToMessageKey(validErr.data.code),
            });
          }
          return;
        }

        if (ev.type === 'REVOKED' || ev.type === 'DISCONNECTED' || ev.type === 'RECONNECT_FAILED') {
          decoder.reset();
          onEvent({
            type: 'LINK_LOST',
            reason: ev.type,
            messageKey: ev.messageKey || 'screen.errors.connectionLost',
          });
        } else if (ev.type === 'RECONNECTED') {
          decoder.reset();
          onEvent({ type: 'RECONNECTED', transport: ev.activeTransport || ev.transport });
        }
      });
    },
  };
}

export const defaultScreenStreamService = createScreenStreamService();
