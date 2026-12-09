import { ERROR_CODES, MOUSE_COMMAND_TYPES } from '@pc-remote-connect/shared';
import {
  MOUSEEVENTF_HWHEEL,
  MOUSEEVENTF_LEFTDOWN,
  MOUSEEVENTF_LEFTUP,
  MOUSEEVENTF_MIDDLEDOWN,
  MOUSEEVENTF_MIDDLEUP,
  MOUSEEVENTF_MOVE,
  MOUSEEVENTF_RIGHTDOWN,
  MOUSEEVENTF_RIGHTUP,
  MOUSEEVENTF_WHEEL,
  makeMouseInput,
} from './WindowsInputDriver.js';

export class MouseController {
  constructor(inputDriver) {
    this.driver = inputDriver;
  }

  execute(command) {
    const { type, payload = {} } = command;

    switch (type) {
      case MOUSE_COMMAND_TYPES.MOVE: {
        const dx = Math.max(-250, Math.min(250, Math.round(payload.deltaX || 0)));
        const dy = Math.max(-250, Math.min(250, Math.round(payload.deltaY || 0)));
        if (dx === 0 && dy === 0) {
          return { ok: true, executed: true };
        }
        return this.driver.dispatchInputs([makeMouseInput(MOUSEEVENTF_MOVE, { dx, dy })]);
      }

      case MOUSE_COMMAND_TYPES.CLICK: {
        const button = payload.button || 'left';
        if (button === 'right') {
          return this.driver.dispatchInputs([
            makeMouseInput(MOUSEEVENTF_RIGHTDOWN),
            makeMouseInput(MOUSEEVENTF_RIGHTUP),
          ]);
        }
        if (button === 'middle') {
          return this.driver.dispatchInputs([
            makeMouseInput(MOUSEEVENTF_MIDDLEDOWN),
            makeMouseInput(MOUSEEVENTF_MIDDLEUP),
          ]);
        }
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_LEFTDOWN),
          makeMouseInput(MOUSEEVENTF_LEFTUP),
        ]);
      }

      case MOUSE_COMMAND_TYPES.DOUBLE_CLICK: {
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_LEFTDOWN),
          makeMouseInput(MOUSEEVENTF_LEFTUP),
          makeMouseInput(MOUSEEVENTF_LEFTDOWN),
          makeMouseInput(MOUSEEVENTF_LEFTUP),
        ]);
      }

      case MOUSE_COMMAND_TYPES.RIGHT_CLICK: {
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_RIGHTDOWN),
          makeMouseInput(MOUSEEVENTF_RIGHTUP),
        ]);
      }

      case MOUSE_COMMAND_TYPES.MIDDLE_CLICK: {
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_MIDDLEDOWN),
          makeMouseInput(MOUSEEVENTF_MIDDLEUP),
        ]);
      }

      case MOUSE_COMMAND_TYPES.SCROLL: {
        const inputs = [];
        const verticalSteps = Math.max(-200, Math.min(200, Math.round(payload.deltaY || 0)));
        const horizontalSteps = Math.max(-200, Math.min(200, Math.round(payload.deltaX || 0)));

        // Windows WHEEL_DELTA = 120 units per notch; scale touch scroll deltas smoothly
        if (verticalSteps !== 0) {
          inputs.push(
            makeMouseInput(MOUSEEVENTF_WHEEL, {
              mouseData: verticalSteps * 24,
            })
          );
        }
        if (horizontalSteps !== 0) {
          inputs.push(
            makeMouseInput(MOUSEEVENTF_HWHEEL, {
              mouseData: horizontalSteps * 24,
            })
          );
        }
        if (inputs.length === 0) {
          return { ok: true, executed: true };
        }
        return this.driver.dispatchInputs(inputs);
      }

      case MOUSE_COMMAND_TYPES.RELEASE_ALL: {
        return this.driver.dispatchInputs([
          makeMouseInput(MOUSEEVENTF_LEFTUP),
          makeMouseInput(MOUSEEVENTF_RIGHTUP),
          makeMouseInput(MOUSEEVENTF_MIDDLEUP),
        ]);
      }

      default:
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          message: `Unsupported mouse command: ${type}`,
        };
    }
  }
}
