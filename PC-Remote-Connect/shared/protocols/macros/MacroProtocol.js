import {
  ALLOWED_SHORTCUT_IDS,
  KEYBOARD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MAX_KEYBOARD_TEXT_LENGTH,
  MEDIA_COMMAND_TYPES,
  MOUSE_COMMAND_TYPES,
  PRESENTATION_COMMAND_TYPES,
} from '../../constants/messageTypes.js';

export const MACRO_SCHEMA_VERSION = 1;
export const MAX_MACRO_ACTIONS = 25;
export const MAX_MACRO_DELAY_MS = 10000;
export const MIN_MACRO_STEP_TIMEOUT_MS = 1000;
export const MAX_MACRO_STEP_TIMEOUT_MS = 30000;
export const DEFAULT_MACRO_STEP_TIMEOUT_MS = 8000;
export const MAX_MACRO_HISTORY = 50;

export const MACRO_ACTION_CATEGORIES = Object.freeze({
  MOUSE_CLICK: 'mouse_click',
  KEYBOARD_SHORTCUT: 'keyboard_shortcut',
  TEXT_INPUT: 'text_input',
  MEDIA_CONTROL: 'media_control',
  SCROLL: 'scroll',
  LAUNCH_APP: 'launch_app',
  PRESENTATION_NAV: 'presentation_nav',
  APP_NAVIGATE: 'app_navigate',
});

export const MACRO_ICONS = Object.freeze([
  'briefcase',
  'presentation',
  'music',
  'book',
  'terminal',
  'sparkles',
  'zap',
  'gamepad',
]);

export const MACRO_ALLOWED_MOUSE_CLICKS = Object.freeze([
  MOUSE_COMMAND_TYPES.CLICK,
  MOUSE_COMMAND_TYPES.DOUBLE_CLICK,
  MOUSE_COMMAND_TYPES.RIGHT_CLICK,
  MOUSE_COMMAND_TYPES.MIDDLE_CLICK,
]);

export const MACRO_ALLOWED_MEDIA_ACTIONS = Object.freeze([
  MEDIA_COMMAND_TYPES.PLAY,
  MEDIA_COMMAND_TYPES.PAUSE,
  MEDIA_COMMAND_TYPES.TOGGLE,
  MEDIA_COMMAND_TYPES.NEXT,
  MEDIA_COMMAND_TYPES.PREVIOUS,
  MEDIA_COMMAND_TYPES.STOP,
  MEDIA_COMMAND_TYPES.VOLUME_UP,
  MEDIA_COMMAND_TYPES.VOLUME_DOWN,
  MEDIA_COMMAND_TYPES.MUTE,
  MEDIA_COMMAND_TYPES.UNMUTE,
]);

export const MACRO_ALLOWED_PRESENTATION_ACTIONS = Object.freeze([
  PRESENTATION_COMMAND_TYPES.START,
  PRESENTATION_COMMAND_TYPES.NEXT,
  PRESENTATION_COMMAND_TYPES.PREVIOUS,
  PRESENTATION_COMMAND_TYPES.END,
  PRESENTATION_COMMAND_TYPES.BLACK_SCREEN,
]);

export const MACRO_ALLOWED_NAV_ROUTES = Object.freeze([
  '/(tabs)',
  '/(tabs)/touchpad',
  '/(tabs)/keyboard',
  '/(tabs)/screen',
  '/(tabs)/more',
  '/more/media',
  '/more/presentation',
  '/more/browser',
  '/more/launcher',
  '/more/monitor',
  '/more/clipboard',
  '/more/files',
]);

export const MACRO_EXECUTION_STATES = Object.freeze({
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  REVOKED: 'revoked',
  FAILED: 'failed',
});

export const MACRO_ERROR_CODES = Object.freeze({
  INVALID_MACRO: 'MACRO_INVALID',
  UNSUPPORTED_ACTION: 'MACRO_UNSUPPORTED_ACTION',
  NOT_CONNECTED: 'MACRO_NOT_CONNECTED',
  WRONG_TARGET_PC: 'MACRO_WRONG_TARGET_PC',
  STEP_TIMEOUT: 'MACRO_STEP_TIMEOUT',
  STEP_FAILED: 'MACRO_STEP_FAILED',
  CANCELLED: 'MACRO_CANCELLED',
  SESSION_REVOKED: 'MACRO_SESSION_REVOKED',
  IMPORT_INVALID: 'MACRO_IMPORT_INVALID',
});

export const MACRO_SENSITIVE_SHORTCUT_IDS = Object.freeze(['alt+f4']);

export const MACRO_BLOCKED_APP_IDS = Object.freeze([
  'cmd',
  'powershell',
  'pwsh',
  'bash',
  'sh',
  'wsl',
  'wscript',
  'cscript',
  'mshta',
  'rundll32',
  'regsvr32',
]);

export function hasDisallowedScriptPattern(value) {
  if (typeof value !== 'string') return false;
  if (value.includes('\0')) return true;
  const lower = value.toLowerCase();
  return (
    /\b(cmd\.exe|powershell\.exe|pwsh\.exe|wscript\.exe|cscript\.exe|mshta\.exe|rundll32\.exe|regsvr32\.exe)\b/.test(
      lower
    ) || /(^|[\\/])(bash|sh|powershell|pwsh)(\.exe)?$/.test(lower.trim())
  );
}

/**
 * Determine whether an individual macro step carries elevated operational sensitivity
 * (e.g., closing an active window, launching a PC application, or injecting typed text).
 * @param {Record<string, any>} action
 */
export function isMacroActionSensitive(action) {
  if (!action || typeof action !== 'object') return false;
  if (action.category === MACRO_ACTION_CATEGORIES.LAUNCH_APP) {
    return true;
  }
  if (action.category === MACRO_ACTION_CATEGORIES.TEXT_INPUT) {
    return true;
  }
  if (
    action.category === MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT &&
    MACRO_SENSITIVE_SHORTCUT_IDS.includes(action.params?.shortcutId)
  ) {
    return true;
  }
  return false;
}

/**
 * Determine whether an entire macro requires explicit confirmation before execution.
 * @param {Record<string, any>} macro
 * @param {{ confirmBeforeRun?: boolean, confirmSensitiveOnly?: boolean }} [settings]
 */
export function shouldConfirmMacroExecution(macro, settings = {}) {
  if (!macro) return true;
  if (macro.confirmBeforeRun === true) return true;
  if (settings.confirmBeforeRun === true && settings.confirmSensitiveOnly !== true) {
    return true;
  }
  const hasSensitiveStep =
    Array.isArray(macro.actions) &&
    macro.actions.some((step) => step.enabled !== false && isMacroActionSensitive(step));
  if (hasSensitiveStep) return true;
  return Boolean(settings.confirmBeforeRun);
}

/**
 * Build an explicit allowlisted export representation of a macro,
 * stripping any unknown fields or accidental credential/token properties.
 * @param {Record<string, any>} macro
 */
export function sanitizeMacroExportRecord(macro) {
  const safeActions = Array.isArray(macro?.actions)
    ? macro.actions.slice(0, MAX_MACRO_ACTIONS).map((step, index) => ({
        id: String(step?.id || `step-${index + 1}`),
        category: String(step?.category || ''),
        label: String(step?.label || '').slice(0, 80),
        params:
          step?.params && typeof step.params === 'object' && !Array.isArray(step.params)
            ? { ...step.params }
            : {},
        delayMs: Math.min(MAX_MACRO_DELAY_MS, Math.max(0, Number(step?.delayMs || 0))),
        enabled: step?.enabled !== false,
      }))
    : [];

  return {
    schemaVersion: MACRO_SCHEMA_VERSION,
    id: String(macro?.id || ''),
    name: String(macro?.name || '').trim().slice(0, 64),
    description: String(macro?.description || '').trim().slice(0, 240),
    icon: MACRO_ICONS.includes(macro?.icon) ? macro.icon : 'zap',
    isPreset: Boolean(macro?.isPreset),
    presetId: typeof macro?.presetId === 'string' && macro.presetId ? macro.presetId : null,
    targetPcDeviceId:
      typeof macro?.targetPcDeviceId === 'string' && macro.targetPcDeviceId.trim()
        ? macro.targetPcDeviceId.trim().slice(0, 128)
        : 'any',
    targetPcName:
      typeof macro?.targetPcName === 'string' && macro.targetPcName.trim()
        ? macro.targetPcName.trim().slice(0, 128)
        : null,
    enabled: macro?.enabled !== false,
    confirmBeforeRun: Boolean(macro?.confirmBeforeRun),
    createdAt:
      typeof macro?.createdAt === 'string' ? macro.createdAt : new Date().toISOString(),
    updatedAt:
      typeof macro?.updatedAt === 'string' ? macro.updatedAt : new Date().toISOString(),
    actions: safeActions,
  };
}

/**
 * Built-in starter automation presets aligned strictly with verified PC Agent controllers.
 * Users can inspect, customize, duplicate, enable/disable, or delete these cleanly.
 */
export function createDefaultMacroPresets(nowIso = '2026-01-01T00:00:00.000Z') {
  return [
    {
      schemaVersion: MACRO_SCHEMA_VERSION,
      id: 'preset-work-mode',
      presetId: 'work',
      isPreset: true,
      name: 'Work Mode',
      description: 'Open File Explorer & Notepad, then switch to Smart Keyboard.',
      icon: 'briefcase',
      targetPcDeviceId: 'any',
      targetPcName: null,
      enabled: true,
      confirmBeforeRun: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      actions: [
        {
          id: 'work-step-1',
          category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
          label: 'Launch File Explorer',
          params: { appId: 'explorer', appName: 'File Explorer' },
          delayMs: 400,
          enabled: true,
        },
        {
          id: 'work-step-2',
          category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
          label: 'Launch Notepad',
          params: { appId: 'notepad', appName: 'Notepad' },
          delayMs: 300,
          enabled: true,
        },
        {
          id: 'work-step-3',
          category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
          label: 'Open Smart Keyboard',
          params: { route: '/(tabs)/keyboard' },
          delayMs: 0,
          enabled: true,
        },
      ],
    },
    {
      schemaVersion: MACRO_SCHEMA_VERSION,
      id: 'preset-presentation-mode',
      presetId: 'presentation',
      isPreset: true,
      name: 'Presentation Mode',
      description: 'Start the active Windows slideshow (F5) and open Presentation controls.',
      icon: 'presentation',
      targetPcDeviceId: 'any',
      targetPcName: null,
      enabled: true,
      confirmBeforeRun: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      actions: [
        {
          id: 'pres-step-1',
          category: MACRO_ACTION_CATEGORIES.PRESENTATION_NAV,
          label: 'Start Slideshow',
          params: { command: PRESENTATION_COMMAND_TYPES.START },
          delayMs: 400,
          enabled: true,
        },
        {
          id: 'pres-step-2',
          category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
          label: 'Open Presentation Screen',
          params: { route: '/more/presentation' },
          delayMs: 0,
          enabled: true,
        },
      ],
    },
    {
      schemaVersion: MACRO_SCHEMA_VERSION,
      id: 'preset-media-mode',
      presetId: 'media',
      isPreset: true,
      name: 'Media Mode',
      description: 'Toggle Windows playback and open the Media Controller.',
      icon: 'music',
      targetPcDeviceId: 'any',
      targetPcName: null,
      enabled: true,
      confirmBeforeRun: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      actions: [
        {
          id: 'media-step-1',
          category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
          label: 'Play / Pause Media',
          params: { command: MEDIA_COMMAND_TYPES.TOGGLE },
          delayMs: 250,
          enabled: true,
        },
        {
          id: 'media-step-2',
          category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
          label: 'Open Media Controller',
          params: { route: '/more/media' },
          delayMs: 0,
          enabled: true,
        },
      ],
    },
    {
      schemaVersion: MACRO_SCHEMA_VERSION,
      id: 'preset-study-mode',
      presetId: 'study',
      isPreset: true,
      name: 'Study Mode',
      description: 'Open Calculator & Microsoft Edge, then open Touchpad.',
      icon: 'book',
      targetPcDeviceId: 'any',
      targetPcName: null,
      enabled: true,
      confirmBeforeRun: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      actions: [
        {
          id: 'study-step-1',
          category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
          label: 'Launch Calculator',
          params: { appId: 'calculator', appName: 'Calculator' },
          delayMs: 350,
          enabled: true,
        },
        {
          id: 'study-step-2',
          category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
          label: 'Launch Microsoft Edge',
          params: { appId: 'msedge', appName: 'Microsoft Edge' },
          delayMs: 300,
          enabled: true,
        },
        {
          id: 'study-step-3',
          category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
          label: 'Open Touchpad',
          params: { route: '/(tabs)/touchpad' },
          delayMs: 0,
          enabled: true,
        },
      ],
    },
  ];
}

export const MACRO_SHARED_CONSTANTS = Object.freeze({
  ALLOWED_SHORTCUT_IDS,
  KEYBOARD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MAX_KEYBOARD_TEXT_LENGTH,
});
