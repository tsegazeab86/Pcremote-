import { BROWSER_COMMAND_TYPES, PROTOCOL_VERSION } from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

export function createBrowserService(connectionManager = defaultConnectionManager) {
  function send(type, payload = {}) {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type,
      payload,
    });
  }

  return {
    back: () => send(BROWSER_COMMAND_TYPES.BACK),
    forward: () => send(BROWSER_COMMAND_TYPES.FORWARD),
    refresh: () => send(BROWSER_COMMAND_TYPES.REFRESH),
    scrollUp: (amount = 240) => send(BROWSER_COMMAND_TYPES.SCROLL_UP, { amount }),
    scrollDown: (amount = 240) => send(BROWSER_COMMAND_TYPES.SCROLL_DOWN, { amount }),
    newTab: () => send(BROWSER_COMMAND_TYPES.NEW_TAB),
    closeTab: (confirmed = false) => send(BROWSER_COMMAND_TYPES.CLOSE_TAB, { confirmed: Boolean(confirmed) }),
    nextTab: () => send(BROWSER_COMMAND_TYPES.NEXT_TAB),
    prevTab: () => send(BROWSER_COMMAND_TYPES.PREV_TAB),
  };
}

export const defaultBrowserService = createBrowserService();
