import {
  CONNECTION_STATUS,
  ERROR_CODES,
  MEDIA_COMMAND_TYPES,
  PROTOCOL_VERSION,
  validateMediaCommand,
  validateMediaInfo,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

/**
 * Validates and dispatches allowlisted media and volume commands through the connection manager.
 * Stage 6: Blocks commands while disconnected; never fakes track metadata, volume levels, or PC delivery.
 */
export function createMediaCommandService(connectionManager = defaultConnectionManager) {
  let isSending = false;

  return {
    isSending() {
      return isSending;
    },

    /**
     * Validate a logical media command without transmitting it.
     */
    buildCommand(type, payload = {}) {
      const candidate = {
        version: PROTOCOL_VERSION,
        type,
        payload,
      };
      const parsed = validateMediaCommand(candidate);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
          messageKey: 'media.errors.invalidCommand',
          issues: parsed.error.issues,
        };
      }
      return {
        ok: true,
        command: parsed.data,
      };
    },

    /**
     * Attempt to send a validated media command to the paired Windows PC Agent.
     */
    async sendCommand(type, payload = {}) {
      if (isSending) {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.RATE_LIMITED,
          messageKey: 'media.errors.sendInProgress',
        };
      }

      const built = this.buildCommand(type, payload);
      if (!built.ok) {
        return {
          ok: false,
          delivered: false,
          code: built.code,
          messageKey: built.messageKey,
        };
      }

      const info = connectionManager.getConnectionInfo();
      if (info.connectionStatus !== CONNECTION_STATUS.CONNECTED) {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'media.errors.connectionRequired',
        };
      }

      const activeAdapter = info.activeTransport
        ? connectionManager.getRegistry().get(info.activeTransport)
        : null;

      if (!activeAdapter || typeof activeAdapter.send !== 'function') {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.NOT_IMPLEMENTED,
          messageKey: 'media.errors.transportUnsupported',
        };
      }

      isSending = true;

      try {
        const result = await activeAdapter.send(built.command);
        const delivered = Boolean(result?.ok);

        let validatedMediaInfo = null;
        if (result?.mediaInfo != null) {
          const parsedInfo = validateMediaInfo(result.mediaInfo);
          if (parsedInfo.success) {
            validatedMediaInfo = parsedInfo.data;
          }
        }

        return {
          ok: delivered,
          delivered,
          type: built.command.type,
          mediaInfo: validatedMediaInfo,
          ...(delivered
            ? {}
            : {
                code: result?.code || ERROR_CODES.UNKNOWN_ERROR,
                messageKey: result?.messageKey || 'media.errors.sendFailed',
              }),
        };
      } catch {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          messageKey: 'media.errors.sendFailed',
        };
      } finally {
        isSending = false;
      }
    },

    play() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.PLAY, {});
    },

    pause() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.PAUSE, {});
    },

    toggle() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.TOGGLE, {});
    },

    previous() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.PREVIOUS, {});
    },

    next() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.NEXT, {});
    },

    stop() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.STOP, {});
    },

    volumeUp() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.VOLUME_UP, {});
    },

    volumeDown() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.VOLUME_DOWN, {});
    },

    mute() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.MUTE, {});
    },

    unmute() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.UNMUTE, {});
    },

    getStatus() {
      return this.sendCommand(MEDIA_COMMAND_TYPES.GET_STATUS, {});
    },
  };
}

export const defaultMediaCommandService = createMediaCommandService();
