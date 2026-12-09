import { BROWSER_COMMAND_TYPES, ERROR_CODES } from '@pc-remote-connect/shared';
import {
  KEY_TO_VK,
  MOUSEEVENTF_WHEEL,
  makeKeyVkInput,
  makeMouseInput,
} from './WindowsInputDriver.js';

function pressCombo(driver, vks) {
  const inputs = [];
  for (const vk of vks) inputs.push(makeKeyVkInput(vk, false));
  for (let i = vks.length - 1; i >= 0; i -= 1) inputs.push(makeKeyVkInput(vks[i], true));
  return driver.dispatchInputs(inputs);
}

/**
 * Browser navigation controller via standard Windows browser keyboard/mouse shortcuts.
 * Never reads browser history, cookies, tabs list, or stored credentials.
 */
export class BrowserController {
  constructor(inputDriver) {
    this.driver = inputDriver;
  }

  execute(command) {
    const { type, payload = {} } = command;

    switch (type) {
      case BROWSER_COMMAND_TYPES.BACK:
        return pressCombo(this.driver, [KEY_TO_VK.alt, KEY_TO_VK.arrowLeft]);

      case BROWSER_COMMAND_TYPES.FORWARD:
        return pressCombo(this.driver, [KEY_TO_VK.alt, KEY_TO_VK.arrowRight]);

      case BROWSER_COMMAND_TYPES.REFRESH:
        return pressCombo(this.driver, [KEY_TO_VK.f5]);

      case BROWSER_COMMAND_TYPES.SCROLL_UP: {
        const delta = Math.max(60, Math.min(600, Math.round(payload.amount ?? 240)));
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_WHEEL, { mouseData: delta }),
        ]);
      }

      case BROWSER_COMMAND_TYPES.SCROLL_DOWN: {
        const delta = Math.max(60, Math.min(600, Math.round(payload.amount ?? 240)));
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_WHEEL, { mouseData: -delta }),
        ]);
      }

      case BROWSER_COMMAND_TYPES.NEW_TAB:
        return pressCombo(this.driver, [KEY_TO_VK.ctrl, 0x54]); // Ctrl+T

      case BROWSER_COMMAND_TYPES.CLOSE_TAB:
        if (payload.confirmed !== true) {
          return {
            ok: false,
            code: ERROR_CODES.CONFIRMATION_REQUIRED,
            message: 'Closing the active browser tab requires explicit confirmation.',
          };
        }
        return pressCombo(this.driver, [KEY_TO_VK.ctrl, 0x57]); // Ctrl+W

      case BROWSER_COMMAND_TYPES.NEXT_TAB:
        return pressCombo(this.driver, [KEY_TO_VK.ctrl, KEY_TO_VK.tab]);

      case BROWSER_COMMAND_TYPES.PREV_TAB:
        return pressCombo(this.driver, [KEY_TO_VK.ctrl, KEY_TO_VK.shift, KEY_TO_VK.tab]);

      default:
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          message: `Unsupported browser command: ${type}`,
        };
    }
  }
}
