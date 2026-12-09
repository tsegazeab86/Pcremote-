import { z } from 'zod';
import {
  BROWSER_COMMAND_TYPES,
  CLIPBOARD_COMMAND_TYPES,
  FILE_COMMAND_TYPES,
  GAMEPAD_BUTTONS,
  GAMEPAD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MAX_CLIPBOARD_TEXT_LENGTH,
  POWER_COMMAND_TYPES,
  PRESENTATION_COMMAND_TYPES,
} from '../../constants/messageTypes.js';
import { PROTOCOL_VERSION } from '../protocol.js';
import { DEFAULT_MAX_FILE_BYTES, validateSafeFileName } from '../files/FileTransferProtocol.js';

const BLOCKED_SHELL_EXECUTABLES = new Set([
  'cmd.exe',
  'powershell.exe',
  'pwsh.exe',
  'bash.exe',
  'sh.exe',
  'wsl.exe',
  'wscript.exe',
  'cscript.exe',
  'mshta.exe',
  'rundll32.exe',
  'regsvr32.exe',
]);

export function validateExecutableShortcutPath(rawPath) {
  if (typeof rawPath !== 'string') {
    return { ok: false, reason: 'Executable path must be a string.' };
  }
  const trimmed = rawPath.trim();
  if (trimmed.length < 6 || trimmed.length > 260) {
    return { ok: false, reason: 'Executable path length out of range.' };
  }
  if (trimmed.includes('..') || trimmed.includes('\0') || /["|&;><`$\n\r]/.test(trimmed)) {
    return { ok: false, reason: 'Executable path contains unsafe characters or traversal.' };
  }
  if (!/^[A-Za-z]:\\[^/]+$/.test(trimmed)) {
    return { ok: false, reason: 'Path must be an absolute Windows drive path (e.g. C:\\Program Files\\...\\app.exe).' };
  }
  const lower = trimmed.toLowerCase();
  if (!lower.endsWith('.exe') && !lower.endsWith('.lnk')) {
    return { ok: false, reason: 'Only .exe or .lnk shortcuts are permitted.' };
  }
  const baseName = lower.split('\\').pop();
  if (BLOCKED_SHELL_EXECUTABLES.has(baseName)) {
    return { ok: false, reason: 'Command interpreters and script hosts cannot be added to App Launcher.' };
  }
  return { ok: true, normalizedPath: trimmed };
}

export const ClipboardCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(CLIPBOARD_COMMAND_TYPES.GET),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(CLIPBOARD_COMMAND_TYPES.SET),
    payload: z.object({
      text: z.string().max(MAX_CLIPBOARD_TEXT_LENGTH),
    }),
  }),
]);

export const PresentationCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(PRESENTATION_COMMAND_TYPES.NEXT),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(PRESENTATION_COMMAND_TYPES.PREVIOUS),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(PRESENTATION_COMMAND_TYPES.START),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(PRESENTATION_COMMAND_TYPES.END),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(PRESENTATION_COMMAND_TYPES.BLACK_SCREEN),
    payload: z.object({}).default({}),
  }),
]);

export const BrowserCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.BACK),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.FORWARD),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.REFRESH),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.SCROLL_UP),
    payload: z.object({ amount: z.number().int().min(1).max(600).default(240) }).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.SCROLL_DOWN),
    payload: z.object({ amount: z.number().int().min(1).max(600).default(240) }).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.NEW_TAB),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.CLOSE_TAB),
    payload: z.object({ confirmed: z.boolean().default(false) }).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.NEXT_TAB),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(BROWSER_COMMAND_TYPES.PREV_TAB),
    payload: z.object({}).default({}),
  }),
]);

export const LauncherCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(LAUNCHER_COMMAND_TYPES.LIST),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(LAUNCHER_COMMAND_TYPES.LAUNCH),
    payload: z.object({
      appId: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT),
    payload: z.object({
      name: z.string().trim().min(1).max(64),
      executablePath: z
        .string()
        .min(6)
        .max(260)
        .refine((p) => validateExecutableShortcutPath(p).ok, {
          message: 'Disallowed or invalid Windows executable path.',
        }),
      confirmExplicit: z.literal(true),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(LAUNCHER_COMMAND_TYPES.REMOVE_SHORTCUT),
    payload: z.object({
      appId: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
    }),
  }),
]);

const GamepadButtonEnum = z.enum(/** @type {[string, ...string[]]} */ (GAMEPAD_BUTTONS));

export const GamepadCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(GAMEPAD_COMMAND_TYPES.STATE),
    payload: z.object({
      axisX: z.number().finite().min(-1).max(1).default(0),
      axisY: z.number().finite().min(-1).max(1).default(0),
      sensitivity: z.number().finite().min(0.25).max(2.0).default(1),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(GAMEPAD_COMMAND_TYPES.BUTTON_DOWN),
    payload: z.object({ button: GamepadButtonEnum }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(GAMEPAD_COMMAND_TYPES.BUTTON_UP),
    payload: z.object({ button: GamepadButtonEnum }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(GAMEPAD_COMMAND_TYPES.RELEASE_ALL),
    payload: z.object({}).default({}),
  }),
]);

export const SafeFileNameSchema = z
  .string()
  .min(1)
  .max(180)
  .refine((val) => validateSafeFileName(val).ok, {
    message: 'Invalid or unsafe file name.',
  });

export const FileTransferCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.LIST),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.UPLOAD_INIT),
    payload: z.object({
      fileName: SafeFileNameSchema,
      size: z.number().int().min(0).max(DEFAULT_MAX_FILE_BYTES * 4),
      mimeType: z.string().max(120).optional(),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.UPLOAD_CHUNK),
    payload: z.object({
      transferId: z.string().min(6).max(128),
      index: z.number().int().min(0).max(100000),
      dataBase64: z.string().min(1).max(24000),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.UPLOAD_COMPLETE),
    payload: z.object({
      transferId: z.string().min(6).max(128),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.DOWNLOAD_INIT),
    payload: z.object({
      fileName: SafeFileNameSchema,
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.DOWNLOAD_CHUNK),
    payload: z.object({
      transferId: z.string().min(6).max(128),
      index: z.number().int().min(0).max(100000),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.CANCEL),
    payload: z.object({
      transferId: z.string().min(6).max(128),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(FILE_COMMAND_TYPES.HISTORY),
    payload: z.object({}).default({}),
  }),
]);

export const PowerActionCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(POWER_COMMAND_TYPES.LOCK),
    payload: z.object({ confirmed: z.literal(true) }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(POWER_COMMAND_TYPES.SLEEP),
    payload: z.object({ confirmed: z.literal(true) }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(POWER_COMMAND_TYPES.RESTART),
    payload: z.object({ confirmed: z.literal(true) }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(POWER_COMMAND_TYPES.SHUTDOWN),
    payload: z.object({ confirmed: z.literal(true) }),
  }),
]);

export function validateClipboardCommand(input) {
  return ClipboardCommandSchema.safeParse(input);
}

export function validatePresentationCommand(input) {
  return PresentationCommandSchema.safeParse(input);
}

export function validateBrowserCommand(input) {
  return BrowserCommandSchema.safeParse(input);
}

export function validateLauncherCommand(input) {
  return LauncherCommandSchema.safeParse(input);
}

export function validateGamepadCommand(input) {
  return GamepadCommandSchema.safeParse(input);
}

export function validateFileTransferCommand(input) {
  return FileTransferCommandSchema.safeParse(input);
}

export function validatePowerActionCommand(input) {
  return PowerActionCommandSchema.safeParse(input);
}
