import { GAMEPAD_COMMAND_TYPES, PROTOCOL_VERSION } from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

export function createGamepadService(connectionManager = defaultConnectionManager) {
  let lastAnalogSentAt = 0;

  function pressButton(button) {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.BUTTON_DOWN,
      payload: { button },
    });
  }

  function releaseButton(button) {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.BUTTON_UP,
      payload: { button },
    });
  }

  function sendAnalogState({ axisX, axisY, sensitivity = 1, force = false }) {
    const now = Date.now();
    if (!force && axisX === 0 && axisY === 0) {
      // Zero release is always sent immediately
    } else if (!force && now - lastAnalogSentAt < 32) {
      return Promise.resolve({ ok: true, throttled: true });
    }
    lastAnalogSentAt = now;
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.STATE,
      payload: {
        axisX: Math.max(-1, Math.min(1, Number(axisX) || 0)),
        axisY: Math.max(-1, Math.min(1, Number(axisY) || 0)),
        sensitivity: Math.max(0.25, Math.min(2, Number(sensitivity) || 1)),
      },
    });
  }

  function releaseAll() {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.RELEASE_ALL,
      payload: {},
    });
  }

  return {
    pressButton,
    releaseButton,
    sendAnalogState,
    releaseAll,
  };
}

export const defaultGamepadService = createGamepadService();
