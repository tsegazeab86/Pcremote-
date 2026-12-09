import { ERROR_CODES, PRESENTATION_COMMAND_TYPES } from '@pc-remote-connect/shared';
import { KEY_TO_VK, makeKeyVkInput } from './WindowsInputDriver.js';

const PRESENTATION_VK_MAP = Object.freeze({
  [PRESENTATION_COMMAND_TYPES.NEXT]: KEY_TO_VK.arrowRight,
  [PRESENTATION_COMMAND_TYPES.PREVIOUS]: KEY_TO_VK.arrowLeft,
  [PRESENTATION_COMMAND_TYPES.START]: KEY_TO_VK.f5,
  [PRESENTATION_COMMAND_TYPES.END]: KEY_TO_VK.escape,
  [PRESENTATION_COMMAND_TYPES.BLACK_SCREEN]: 0x42, // 'B' key (PowerPoint / Keynote / Impress black screen toggle)
});

/**
 * Presentation slideshow controller executing standard Windows presentation hotkeys via SendInput.
 */
export class PresentationController {
  constructor(inputDriver) {
    this.driver = inputDriver;
  }

  execute(command) {
    const vk = PRESENTATION_VK_MAP[command?.type];
    if (!vk) {
      return {
        ok: false,
        code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
        message: `Unsupported presentation command: ${command?.type}`,
      };
    }

    return this.driver.dispatchInputs([
      makeKeyVkInput(vk, false),
      makeKeyVkInput(vk, true),
    ]);
  }
}
