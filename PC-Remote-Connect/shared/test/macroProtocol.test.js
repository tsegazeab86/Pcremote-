import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MACRO_ACTION_CATEGORIES,
  MACRO_ERROR_CODES,
  MACRO_SCHEMA_VERSION,
  createDefaultMacroPresets,
  hasDisallowedScriptPattern,
  isMacroActionSensitive,
  sanitizeMacroExportRecord,
  shouldConfirmMacroExecution,
  validateMacroAction,
  validateMacroDefinition,
  validateMacroExportBundle,
} from '../index.js';

test('MacroProtocol validates all 8 approved action categories and default presets', () => {
  const presets = createDefaultMacroPresets();
  assert.equal(presets.length, 4);

  for (const preset of presets) {
    const res = validateMacroDefinition(preset);
    assert.equal(res.success, true, `Preset ${preset.id} should pass Zod validation`);
  }

  const samples = [
    {
      id: 's1',
      category: MACRO_ACTION_CATEGORIES.MOUSE_CLICK,
      params: { command: 'mouse.doubleClick' },
      delayMs: 100,
      enabled: true,
    },
    {
      id: 's2',
      category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
      params: { shortcutId: 'ctrl+c' },
      delayMs: 50,
      enabled: true,
    },
    {
      id: 's3',
      category: MACRO_ACTION_CATEGORIES.TEXT_INPUT,
      params: { text: 'Hello Windows' },
      delayMs: 150,
      enabled: true,
    },
    {
      id: 's4',
      category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
      params: { command: 'media.volumeUp' },
      delayMs: 0,
      enabled: true,
    },
    {
      id: 's5',
      category: MACRO_ACTION_CATEGORIES.SCROLL,
      params: { command: 'mouse.scroll', deltaX: 0, deltaY: -120 },
      delayMs: 200,
      enabled: true,
    },
    {
      id: 's6',
      category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
      params: { appId: 'notepad', appName: 'Notepad' },
      delayMs: 300,
      enabled: true,
    },
    {
      id: 's7',
      category: MACRO_ACTION_CATEGORIES.PRESENTATION_NAV,
      params: { command: 'presentation.next' },
      delayMs: 100,
      enabled: true,
    },
    {
      id: 's8',
      category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
      params: { route: '/(tabs)/touchpad' },
      delayMs: 0,
      enabled: true,
    },
  ];

  for (const step of samples) {
    const parsed = validateMacroAction(step);
    assert.equal(parsed.success, true, `Category ${step.category} failed validation`);
  }
});

test('MacroValidation strictly rejects shell scripts, unknown actions, and disallowed routes', () => {
  assert.equal(hasDisallowedScriptPattern('C:\\Windows\\System32\\powershell.exe'), true);
  assert.equal(hasDisallowedScriptPattern('cmd.exe /c dir'), true);

  const badShellApp = validateMacroAction({
    id: 'bad-1',
    category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
    params: { appId: 'powershell' },
  });
  assert.equal(badShellApp.success, false);

  const badUnknownCat = validateMacroAction({
    id: 'bad-2',
    category: 'shell_exec',
    params: { cmd: 'whoami' },
  });
  assert.equal(badUnknownCat.success, false);

  const badRoute = validateMacroAction({
    id: 'bad-3',
    category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
    params: { route: 'https://evil.invalid/phish' },
  });
  assert.equal(badRoute.success, false);

  const badShortcut = validateMacroAction({
    id: 'bad-4',
    category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
    params: { shortcutId: 'ctrl+alt+del' },
  });
  assert.equal(badShortcut.success, false);

  const badText = validateMacroAction({
    id: 'bad-5',
    category: MACRO_ACTION_CATEGORIES.TEXT_INPUT,
    params: { text: 'x'.repeat(501) },
  });
  assert.equal(badText.success, false);
});

test('Sensitivity classification and export sanitization enforce security invariants', () => {
  const closeWindowStep = {
    id: 'k1',
    category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
    params: { shortcutId: 'alt+f4' },
    enabled: true,
  };
  const safeMediaStep = {
    id: 'm1',
    category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
    params: { command: 'media.next' },
    enabled: true,
  };

  assert.equal(isMacroActionSensitive(closeWindowStep), true);
  assert.equal(isMacroActionSensitive(safeMediaStep), false);

  const macro = {
    schemaVersion: MACRO_SCHEMA_VERSION,
    id: 'm-sensitive',
    name: 'Close App',
    description: '',
    icon: 'zap',
    isPreset: false,
    presetId: null,
    targetPcDeviceId: 'any',
    targetPcName: null,
    enabled: true,
    confirmBeforeRun: false,
    sessionToken: 'MUST_NEVER_BE_EXPORTED',
    password: 'secret-password',
    actions: [closeWindowStep],
  };

  assert.equal(
    shouldConfirmMacroExecution(macro, { confirmBeforeRun: false, confirmSensitiveOnly: true }),
    true
  );

  const sanitized = sanitizeMacroExportRecord(macro);
  assert.equal('sessionToken' in sanitized, false);
  assert.equal('password' in sanitized, false);

  const bundleCheck = validateMacroExportBundle({
    format: 'pc-remote-connect-macro-bundle',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    macros: [sanitized],
  });
  assert.equal(bundleCheck.success, true);
  assert.equal(MACRO_ERROR_CODES.WRONG_TARGET_PC, 'MACRO_WRONG_TARGET_PC');
});
