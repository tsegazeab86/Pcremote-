import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BROWSER_COMMAND_TYPES,
  CLIPBOARD_COMMAND_TYPES,
  DEFAULT_MAX_FILE_BYTES,
  FILE_COMMAND_TYPES,
  GAMEPAD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MAX_CLIPBOARD_TEXT_LENGTH,
  POWER_COMMAND_TYPES,
  PRESENTATION_COMMAND_TYPES,
  PROTOCOL_VERSION,
  validateBrowserCommand,
  validateClipboardCommand,
  validateExecutableShortcutPath,
  validateFileTransferCommand,
  validateGamepadCommand,
  validateLauncherCommand,
  validatePCInfo,
  validatePowerActionCommand,
  validatePresentationCommand,
  validateSafeFileName,
} from '../index.js';

test('validateSafeFileName enforces strict filename sanitation and blocks traversal or Windows reserved names', () => {
  assert.equal(validateSafeFileName('notes.txt').ok, true);
  assert.equal(validateSafeFileName('Screenshot_2026-01-01 (1).png').ok, true);

  for (const unsafe of [
    '../secret.txt',
    '..\\Windows\\win.ini',
    'folder/file.txt',
    'folder\\file.txt',
    'CON',
    'con.txt',
    'NUL.bin',
    'LPT1',
    'bad\0name.txt',
    'pipe|name.txt',
    '',
    '.',
    '..',
  ]) {
    const res = validateSafeFileName(unsafe);
    assert.equal(res.ok, false, `Expected "${unsafe}" to be rejected`);
  }
});

test('validateExecutableShortcutPath permits valid .exe/.lnk shortcuts and blocks shell interpreters & traversal', () => {
  assert.equal(
    validateExecutableShortcutPath('C:\\Program Files\\Mozilla Firefox\\firefox.exe').ok,
    true
  );
  assert.equal(
    validateExecutableShortcutPath('D:\\Tools\\MyApp.lnk').ok,
    true
  );

  for (const blocked of [
    'C:\\Windows\\System32\\cmd.exe',
    'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
    'C:\\Windows\\System32\\wscript.exe',
    'C:\\Windows\\System32\\mshta.exe',
    'C:\\Apps\\script.bat',
    'C:\\Apps\\run.ps1',
    'C:\\Apps\\..\\System32\\notepad.exe',
    'notepad.exe',
    'C:\\Apps\\app.exe & calc.exe',
  ]) {
    const res = validateExecutableShortcutPath(blocked);
    assert.equal(res.ok, false, `Expected "${blocked}" to be blocked`);
  }
});

test('Stage 10 command Zod schemas validate allowed commands and reject malformed or unconfirmed payloads', () => {
  assert.equal(
    validateClipboardCommand({
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.GET,
      payload: {},
    }).success,
    true
  );
  assert.equal(
    validateClipboardCommand({
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.SET,
      payload: { text: 'hello' },
    }).success,
    true
  );
  assert.equal(
    validateClipboardCommand({
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.SET,
      payload: { text: 'x'.repeat(MAX_CLIPBOARD_TEXT_LENGTH + 1) },
    }).success,
    false
  );

  assert.equal(
    validatePresentationCommand({
      version: PROTOCOL_VERSION,
      type: PRESENTATION_COMMAND_TYPES.BLACK_SCREEN,
      payload: {},
    }).success,
    true
  );

  assert.equal(
    validateBrowserCommand({
      version: PROTOCOL_VERSION,
      type: BROWSER_COMMAND_TYPES.CLOSE_TAB,
      payload: { confirmed: true },
    }).success,
    true
  );

  // Launcher ADD_SHORTCUT requires explicit confirmExplicit: true and safe path
  assert.equal(
    validateLauncherCommand({
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT,
      payload: {
        name: 'Calc',
        executablePath: 'C:\\Windows\\System32\\calc.exe',
        confirmExplicit: false,
      },
    }).success,
    false
  );
  assert.equal(
    validateLauncherCommand({
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT,
      payload: {
        name: 'Calc',
        executablePath: 'C:\\Windows\\System32\\calc.exe',
        confirmExplicit: true,
      },
    }).success,
    true
  );

  assert.equal(
    validateGamepadCommand({
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.STATE,
      payload: { axisX: -0.75, axisY: 0.5, sensitivity: 1.25 },
    }).success,
    true
  );
  assert.equal(
    validateGamepadCommand({
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.BUTTON_DOWN,
      payload: { button: 'invalid_key' },
    }).success,
    false
  );

  assert.equal(
    validateFileTransferCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.UPLOAD_INIT,
      payload: { fileName: '../escape.txt', size: 12 },
    }).success,
    false
  );
  assert.equal(
    validateFileTransferCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.UPLOAD_INIT,
      payload: { fileName: 'report.pdf', size: DEFAULT_MAX_FILE_BYTES },
    }).success,
    true
  );

  // Power actions require confirmed === true
  assert.equal(
    validatePowerActionCommand({
      version: PROTOCOL_VERSION,
      type: POWER_COMMAND_TYPES.SHUTDOWN,
      payload: { confirmed: false },
    }).success,
    false
  );
  assert.equal(
    validatePowerActionCommand({
      version: PROTOCOL_VERSION,
      type: POWER_COMMAND_TYPES.LOCK,
      payload: { confirmed: true },
    }).success,
    true
  );
});

test('PCInfoSchema accepts Stage 10 isCharging and agentStatus fields cleanly', () => {
  const res = validatePCInfo({
    deviceId: 'pc-dev-01',
    deviceName: 'WORKSTATION-01',
    operatingSystem: 'Windows 11 Pro',
    operatingSystemVersion: '10.0.22631',
    transport: 'WIFI',
    connectionStatus: 'CONNECTED',
    cpuUsage: 22,
    memoryUsage: 48,
    diskUsage: 61,
    batteryLevel: 85,
    isCharging: true,
    agentStatus: 'running',
    networkStatus: 'Wi-Fi Connected',
    uptime: 3600,
  });
  assert.equal(res.success, true);
  assert.equal(res.data.isCharging, true);
  assert.equal(res.data.agentStatus, 'running');
});
