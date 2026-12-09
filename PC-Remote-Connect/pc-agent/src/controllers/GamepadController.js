import { ERROR_CODES, GAMEPAD_COMMAND_TYPES } from '@pc-remote-connect/shared';
import { KEY_TO_VK, makeKeyVkInput } from './WindowsInputDriver.js';

// Honest keyboard-compatibility mapping for PC games & apps accepting keyboard controls
const GAMEPAD_BUTTON_VK = Object.freeze({
  a: KEY_TO_VK.space, // Jump / Confirm
  b: KEY_TO_VK.escape, // Back / Cancel
  x: 0x45, // 'E' Interact
  y: 0x52, // 'R' Reload / Secondary
  up: KEY_TO_VK.arrowUp,
  down: KEY_TO_VK.arrowDown,
  left: KEY_TO_VK.arrowLeft,
  right: KEY_TO_VK.arrowRight,
  lb: 0x51, // 'Q'
  rb: KEY_TO_VK.shift, // Sprint / Boost
  start: KEY_TO_VK.enter,
  back: KEY_TO_VK.tab,
});

const ANALOG_DIRECTION_VKS = Object.freeze({
  up: 0x57, // 'W'
  down: 0x53, // 'S'
  left: 0x41, // 'A'
  right: 0x44, // 'D'
});

function getSessionHeldMap(session) {
  if (!session) return new Map();
  if (!session.heldGamepadVks) {
    session.heldGamepadVks = new Map();
  }
  return session.heldGamepadVks;
}

/**
 * Virtual Gamepad controller mapping analog stick + buttons to deterministic Windows keyboard key state.
 * Tracks held keys per session and releases all pressed keys cleanly on disconnect/revocation/unmount.
 */
export class GamepadController {
  constructor(inputDriver) {
    this.driver = inputDriver;
  }

  execute(command, session) {
    const { type, payload = {} } = command;
    const held = getSessionHeldMap(session);

    switch (type) {
      case GAMEPAD_COMMAND_TYPES.BUTTON_DOWN: {
        const vk = GAMEPAD_BUTTON_VK[payload.button];
        if (!vk) {
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: `Unsupported gamepad button: ${payload.button}`,
          };
        }
        const keyToken = `btn:${payload.button}`;
        if (held.get(keyToken) === vk) {
          return { ok: true };
        }
        held.set(keyToken, vk);
        return this.driver.dispatchInputs([makeKeyVkInput(vk, false)]);
      }

      case GAMEPAD_COMMAND_TYPES.BUTTON_UP: {
        const vk = GAMEPAD_BUTTON_VK[payload.button];
        if (!vk) {
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: `Unsupported gamepad button: ${payload.button}`,
          };
        }
        const keyToken = `btn:${payload.button}`;
        held.delete(keyToken);
        return this.driver.dispatchInputs([makeKeyVkInput(vk, true)]);
      }

      case GAMEPAD_COMMAND_TYPES.STATE: {
        const sensitivity = Number(payload.sensitivity ?? 1);
        const threshold = Math.max(0.18, Math.min(0.55, 0.35 / Math.max(0.5, sensitivity)));
        const axisX = Number(payload.axisX ?? 0);
        const axisY = Number(payload.axisY ?? 0);

        const desired = {
          left: axisX <= -threshold,
          right: axisX >= threshold,
          up: axisY <= -threshold,
          down: axisY >= threshold,
        };

        const inputs = [];
        for (const [dir, active] of Object.entries(desired)) {
          const token = `axis:${dir}`;
          const vk = ANALOG_DIRECTION_VKS[dir];
          const wasHeld = held.has(token);
          if (active && !wasHeld) {
            held.set(token, vk);
            inputs.push(makeKeyVkInput(vk, false));
          } else if (!active && wasHeld) {
            held.delete(token);
            inputs.push(makeKeyVkInput(vk, true));
          }
        }
        if (inputs.length === 0) return { ok: true };
        return this.driver.dispatchInputs(inputs);
      }

      case GAMEPAD_COMMAND_TYPES.RELEASE_ALL:
        return this.releaseAll(session);

      default:
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          message: `Unsupported gamepad command: ${type}`,
        };
    }
  }

  releaseAll(session) {
    const held = getSessionHeldMap(session);
    if (held.size === 0) return { ok: true, sent: 0 };

    const inputs = [];
    for (const vk of held.values()) {
      inputs.push(makeKeyVkInput(vk, true));
    }
    held.clear();
    return this.driver.dispatchInputs(inputs);
  }
}
