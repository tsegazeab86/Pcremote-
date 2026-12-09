import {
  CONNECTION_STATUS,
  ERROR_CODES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  validateMouseCommand,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

/**
 * Validates and dispatches logical mouse commands through the connection manager.
 * Stage 5: Blocks commands while disconnected or when no active transport exists; never fakes PC control.
 */
export function createMouseCommandService(connectionManager = defaultConnectionManager) {
  return {
    /**
     * Validate a logical mouse command without transmitting it.
     */
    buildCommand(type, payload = {}) {
      const candidate = {
        version: PROTOCOL_VERSION,
        type,
        payload,
      };
      const parsed = validateMouseCommand(candidate);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
          messageKey: 'touchpad.errors.invalidCommand',
          issues: parsed.error.issues,
        };
      }
      return {
        ok: true,
        command: parsed.data,
      };
    },

    /**
     * Attempt to send a validated mouse command to the paired Windows PC Agent.
     */
    async sendCommand(type, payload = {}) {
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
          messageKey: 'touchpad.errors.connectionRequired',
          command: built.command,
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
          messageKey: 'touchpad.errors.transportUnsupported',
          command: built.command,
        };
      }

      try {
        const result = await activeAdapter.send(built.command);
        return {
          ok: Boolean(result?.ok),
          delivered: Boolean(result?.ok),
          command: built.command,
          ...(result?.ok ? {} : { code: result?.code || ERROR_CODES.UNKNOWN_ERROR }),
        };
      } catch {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          messageKey: 'touchpad.errors.sendFailed',
        };
      }
    },

    sendMove(deltaX, deltaY) {
      return this.sendCommand(MOUSE_COMMAND_TYPES.MOVE, { deltaX, deltaY });
    },

    sendLeftClick() {
      return this.sendCommand(MOUSE_COMMAND_TYPES.CLICK, { button: 'left' });
    },

    sendRightClick() {
      return this.sendCommand(MOUSE_COMMAND_TYPES.RIGHT_CLICK, {});
    },

    sendMiddleClick() {
      return this.sendCommand(MOUSE_COMMAND_TYPES.MIDDLE_CLICK, {});
    },

    sendDoubleClick() {
      return this.sendCommand(MOUSE_COMMAND_TYPES.DOUBLE_CLICK, { button: 'left' });
    },

    sendScroll(deltaX, deltaY) {
      return this.sendCommand(MOUSE_COMMAND_TYPES.SCROLL, { deltaX, deltaY });
    },

    sendReleaseAll() {
      return this.sendCommand(MOUSE_COMMAND_TYPES.RELEASE_ALL, {});
    },
  };
}

export const defaultMouseCommandService = createMouseCommandService();
