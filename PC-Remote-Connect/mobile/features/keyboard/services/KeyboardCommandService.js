import {
  CONNECTION_STATUS,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  PROTOCOL_VERSION,
  validateKeyboardCommand,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

/**
 * Validates and dispatches allowlisted keyboard commands through the connection manager.
 * Stage 6: Blocks commands while disconnected; never logs or persists private typed text; never fakes PC delivery.
 */
export function createKeyboardCommandService(connectionManager = defaultConnectionManager) {
  let isSending = false;

  return {
    isSending() {
      return isSending;
    },

    /**
     * Validate a logical keyboard command without transmitting it.
     */
    buildCommand(type, payload = {}) {
      const candidate = {
        version: PROTOCOL_VERSION,
        type,
        payload,
      };
      const parsed = validateKeyboardCommand(candidate);
      if (!parsed.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
          messageKey: 'keyboard.errors.invalidCommand',
          issues: parsed.error.issues,
        };
      }
      return {
        ok: true,
        command: parsed.data,
      };
    },

    /**
     * Attempt to send a validated keyboard command to the paired Windows PC Agent.
     */
    async sendCommand(type, payload = {}, options = {}) {
      const { bypassLock = false } = options;

      if (!bypassLock && isSending) {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.RATE_LIMITED,
          messageKey: 'keyboard.errors.sendInProgress',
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
          messageKey: 'keyboard.errors.connectionRequired',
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
          messageKey: 'keyboard.errors.transportUnsupported',
        };
      }

      if (!bypassLock) {
        isSending = true;
      }

      try {
        const result = await activeAdapter.send(built.command);
        const delivered = Boolean(result?.ok);
        return {
          ok: delivered,
          delivered,
          type: built.command.type,
          ...(delivered
            ? {}
            : {
                code: result?.code || ERROR_CODES.UNKNOWN_ERROR,
                messageKey: result?.messageKey || 'keyboard.errors.sendFailed',
              }),
        };
      } catch {
        return {
          ok: false,
          delivered: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          messageKey: 'keyboard.errors.sendFailed',
        };
      } finally {
        if (!bypassLock) {
          isSending = false;
        }
      }
    },

    sendText(text) {
      return this.sendCommand(KEYBOARD_COMMAND_TYPES.TEXT, { text });
    },

    sendKey(key, modifiers = []) {
      return this.sendCommand(KEYBOARD_COMMAND_TYPES.KEY, { key, modifiers });
    },

    sendKeyDown(key) {
      return this.sendCommand(KEYBOARD_COMMAND_TYPES.KEY_DOWN, { key });
    },

    sendKeyUp(key) {
      return this.sendCommand(KEYBOARD_COMMAND_TYPES.KEY_UP, { key });
    },

    sendShortcut(shortcutId) {
      return this.sendCommand(KEYBOARD_COMMAND_TYPES.SHORTCUT, { shortcutId });
    },

    releaseAll() {
      return this.sendCommand(KEYBOARD_COMMAND_TYPES.RELEASE_ALL, {}, { bypassLock: true });
    },
  };
}

export const defaultKeyboardCommandService = createKeyboardCommandService();
