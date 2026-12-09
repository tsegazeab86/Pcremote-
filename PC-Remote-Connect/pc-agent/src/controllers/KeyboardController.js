import {
  ALLOWED_MODIFIER_KEYS,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MAX_KEYBOARD_TEXT_LENGTH,
} from '@pc-remote-connect/shared';
import {
  KEY_TO_VK,
  makeKeyVkInput,
  makeUnicodeCharInputs,
} from './WindowsInputDriver.js';

const SHORTCUT_KEY_SEQUENCES = Object.freeze({
  'ctrl+c': [KEY_TO_VK.ctrl, 0x43],
  'ctrl+v': [KEY_TO_VK.ctrl, 0x56],
  'ctrl+x': [KEY_TO_VK.ctrl, 0x58],
  'ctrl+a': [KEY_TO_VK.ctrl, 0x41],
  'ctrl+z': [KEY_TO_VK.ctrl, 0x5a],
  'ctrl+s': [KEY_TO_VK.ctrl, 0x53],
  'ctrl+f': [KEY_TO_VK.ctrl, 0x46],
  'alt+tab': [KEY_TO_VK.alt, KEY_TO_VK.tab],
  'alt+f4': [KEY_TO_VK.alt, KEY_TO_VK.f4],
  'win+d': [KEY_TO_VK.win, 0x44],
  'win+e': [KEY_TO_VK.win, 0x45],
});

export class KeyboardController {
  constructor(inputDriver) {
    this.driver = inputDriver;
  }

  execute(command, session) {
    const { type, payload = {} } = command;

    switch (type) {
      case KEYBOARD_COMMAND_TYPES.TEXT: {
        const text = payload.text;
        if (typeof text !== 'string' || text.length === 0 || text.length > MAX_KEYBOARD_TEXT_LENGTH) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
            message: 'Keyboard text length out of allowed range.',
          };
        }

        const inputs = [];
        for (let i = 0; i < text.length; i += 1) {
          const code = text.charCodeAt(i);
          if (code === 0x0a) {
            inputs.push(makeKeyVkInput(KEY_TO_VK.enter, false), makeKeyVkInput(KEY_TO_VK.enter, true));
          } else if (code === 0x0d) {
            // Skip CR when paired with LF; if standalone CR treat as Enter only if not followed by LF
            if (text.charCodeAt(i + 1) !== 0x0a) {
              inputs.push(makeKeyVkInput(KEY_TO_VK.enter, false), makeKeyVkInput(KEY_TO_VK.enter, true));
            }
          } else if (code === 0x09) {
            inputs.push(makeKeyVkInput(KEY_TO_VK.tab, false), makeKeyVkInput(KEY_TO_VK.tab, true));
          } else {
            inputs.push(...makeUnicodeCharInputs(code));
          }
        }

        return this.driver.dispatchInputs(inputs);
      }

      case KEYBOARD_COMMAND_TYPES.KEY: {
        const vk = KEY_TO_VK[payload.key];
        if (!vk) {
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: `Unsupported key: ${payload.key}`,
          };
        }

        const modifiers = Array.isArray(payload.modifiers) ? payload.modifiers : [];
        const modVks = modifiers
          .map((m) => KEY_TO_VK[m])
          .filter(Boolean);

        const inputs = [];
        for (const mVk of modVks) inputs.push(makeKeyVkInput(mVk, false));
        inputs.push(makeKeyVkInput(vk, false), makeKeyVkInput(vk, true));
        for (let i = modVks.length - 1; i >= 0; i -= 1) {
          inputs.push(makeKeyVkInput(modVks[i], true));
        }

        return this.driver.dispatchInputs(inputs);
      }

      case KEYBOARD_COMMAND_TYPES.KEY_DOWN: {
        const vk = KEY_TO_VK[payload.key];
        if (!vk || !ALLOWED_MODIFIER_KEYS.includes(payload.key)) {
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: 'Only allowlisted modifier keys support keyDown.',
          };
        }
        session?.heldModifiers?.add(payload.key);
        return this.driver.dispatchInputs([makeKeyVkInput(vk, false)]);
      }

      case KEYBOARD_COMMAND_TYPES.KEY_UP: {
        const vk = KEY_TO_VK[payload.key];
        if (!vk || !ALLOWED_MODIFIER_KEYS.includes(payload.key)) {
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: 'Only allowlisted modifier keys support keyUp.',
          };
        }
        session?.heldModifiers?.delete(payload.key);
        return this.driver.dispatchInputs([makeKeyVkInput(vk, true)]);
      }

      case KEYBOARD_COMMAND_TYPES.SHORTCUT: {
        const seq = SHORTCUT_KEY_SEQUENCES[payload.shortcutId];
        if (!seq) {
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: `Unsupported shortcut: ${payload.shortcutId}`,
          };
        }
        const inputs = [];
        for (const vk of seq) inputs.push(makeKeyVkInput(vk, false));
        for (let i = seq.length - 1; i >= 0; i -= 1) {
          inputs.push(makeKeyVkInput(seq[i], true));
        }
        return this.driver.dispatchInputs(inputs);
      }

      case KEYBOARD_COMMAND_TYPES.RELEASE_ALL: {
        return this.releaseHeldModifiers(session);
      }

      default:
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          message: `Unsupported keyboard command: ${type}`,
        };
    }
  }

  releaseHeldModifiers(session) {
    const keysToRelease =
      session?.heldModifiers && session.heldModifiers.size > 0
        ? Array.from(session.heldModifiers)
        : ALLOWED_MODIFIER_KEYS;

    const inputs = keysToRelease
      .map((k) => KEY_TO_VK[k])
      .filter(Boolean)
      .map((vk) => makeKeyVkInput(vk, true));

    session?.heldModifiers?.clear();
    return this.driver.dispatchInputs(inputs);
  }
}
