import {
  BROWSER_COMMAND_TYPES,
  CLIPBOARD_COMMAND_TYPES,
  ERROR_CODES,
  GAMEPAD_COMMAND_TYPES,
  KEYBOARD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MOUSE_COMMAND_TYPES,
  POWER_COMMAND_TYPES,
  PRESENTATION_COMMAND_TYPES,
  validateRemoteControlCommand,
} from '@pc-remote-connect/shared';
import { recordSecurityEvent } from '../utils/logger.js';

const MOUSE_TYPE_SET = new Set(Object.values(MOUSE_COMMAND_TYPES));
const KEYBOARD_TYPE_SET = new Set(Object.values(KEYBOARD_COMMAND_TYPES));
const MEDIA_TYPE_SET = new Set(Object.values(MEDIA_COMMAND_TYPES));
const CLIPBOARD_TYPE_SET = new Set(Object.values(CLIPBOARD_COMMAND_TYPES));
const PRESENTATION_TYPE_SET = new Set(Object.values(PRESENTATION_COMMAND_TYPES));
const BROWSER_TYPE_SET = new Set(Object.values(BROWSER_COMMAND_TYPES));
const LAUNCHER_TYPE_SET = new Set(Object.values(LAUNCHER_COMMAND_TYPES));
const GAMEPAD_TYPE_SET = new Set(Object.values(GAMEPAD_COMMAND_TYPES));
const POWER_TYPE_SET = new Set(Object.values(POWER_COMMAND_TYPES));

/**
 * Strict allowlist CommandDispatcher verifying session, command schemas, rate limits, and routing only to explicit controllers.
 * Never executes arbitrary shell scripts or PowerShell instructions.
 */
export class CommandDispatcher {
  constructor({
    mouseController,
    keyboardController,
    mediaController,
    clipboardController = null,
    presentationController = null,
    browserController = null,
    appLauncherController = null,
    gamepadController = null,
    powerController = null,
    rateLimiter,
    config,
  }) {
    this.mouseController = mouseController;
    this.keyboardController = keyboardController;
    this.mediaController = mediaController;
    this.clipboardController = clipboardController;
    this.presentationController = presentationController;
    this.browserController = browserController;
    this.appLauncherController = appLauncherController;
    this.gamepadController = gamepadController;
    this.powerController = powerController;
    this.rateLimiter = rateLimiter;
    this.config = config;
  }

  dispatch(rawCommand, session) {
    if (!session || session.revoked) {
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Authenticated active session required before dispatching commands.',
      };
    }

    const rate = this.rateLimiter.consume(
      `cmd:${session.sessionId}`,
      this.config.commandRateLimitMax,
      this.config.commandRateLimitWindowMs
    );
    if (!rate.allowed) {
      return {
        ok: false,
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Command rate limit exceeded.',
      };
    }

    const parsed = validateRemoteControlCommand(rawCommand);
    if (!parsed.success) {
      recordSecurityEvent({
        level: 'warn',
        type: 'UNKNOWN_OR_INVALID_COMMAND',
        message: 'Rejected unknown or malformed command',
        meta: {
          sessionId: session.sessionId,
          deviceId: session.deviceId,
          attemptedType: typeof rawCommand?.type === 'string' ? rawCommand.type : 'unknown',
        },
      });
      return {
        ok: false,
        code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
        message: 'Command type or payload rejected by strict allowlist.',
      };
    }

    const command = parsed.data;
    if (MOUSE_TYPE_SET.has(command.type)) {
      return this.mouseController.execute(command, session);
    }
    if (KEYBOARD_TYPE_SET.has(command.type)) {
      return this.keyboardController.execute(command, session);
    }
    if (MEDIA_TYPE_SET.has(command.type)) {
      return this.mediaController.execute(command, session);
    }
    if (CLIPBOARD_TYPE_SET.has(command.type) && this.clipboardController) {
      return this.clipboardController.execute(command, session);
    }
    if (PRESENTATION_TYPE_SET.has(command.type) && this.presentationController) {
      return this.presentationController.execute(command, session);
    }
    if (BROWSER_TYPE_SET.has(command.type) && this.browserController) {
      return this.browserController.execute(command, session);
    }
    if (LAUNCHER_TYPE_SET.has(command.type) && this.appLauncherController) {
      return this.appLauncherController.execute(command, session);
    }
    if (GAMEPAD_TYPE_SET.has(command.type) && this.gamepadController) {
      return this.gamepadController.execute(command, session);
    }
    if (POWER_TYPE_SET.has(command.type) && this.powerController) {
      return this.powerController.execute(command, session);
    }

    return {
      ok: false,
      code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
      message: `Unsupported command category: ${command.type}`,
    };
  }

  cleanupSession(session) {
    if (!session) return;
    if (session.heldModifiers && session.heldModifiers.size > 0) {
      this.keyboardController.releaseHeldModifiers(session);
    }
    if (this.gamepadController) {
      this.gamepadController.releaseAll(session);
    }
    this.mouseController.execute({ type: MOUSE_COMMAND_TYPES.RELEASE_ALL, payload: {} }, session);
  }
}
