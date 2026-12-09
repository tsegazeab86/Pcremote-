export const MACRO_HISTORY_MAX_BYTES = 64 * 1024;
export const MACROS_STORAGE_KEY = 'pc-remote-connect:macros-v1';
export const MACRO_SETTINGS_STORAGE_KEY = 'pc-remote-connect:macro-settings-v1';

export const DEFAULT_MACRO_SETTINGS = Object.freeze({
  confirmBeforeRun: true,
  confirmSensitiveOnly: false,
  defaultStepDelayMs: 250,
  stepTimeoutMs: 8000,
});

export function createMacroId(prefix = 'macro') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function noop() {}
