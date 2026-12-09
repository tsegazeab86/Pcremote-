import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BROWSER_COMMAND_TYPES,
  CLIPBOARD_COMMAND_TYPES,
  CONNECTION_STATUS,
  ERROR_CODES,
  FILE_COMMAND_TYPES,
  GAMEPAD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  POWER_COMMAND_TYPES,
  PRESENTATION_COMMAND_TYPES,
  TRANSPORT_TYPES,
  VOICE_INTENT_TYPES,
} from '@pc-remote-connect/shared';
import { parseVoiceCommand } from '../features/voice/services/VoiceCommandParser.js';
import { createSpeechRecognitionService } from '../features/voice/services/SpeechRecognitionService.js';
import {
  decodeBase64ToUint8Array,
  encodeUint8ArrayToBase64,
  splitBase64IntoChunks,
  validateClientUploadCandidate,
} from '../features/files/services/FileValidationService.js';
import { createFileTransferService } from '../features/files/services/FileTransferService.js';
import { createFileTransferStore } from '../features/files/store/fileTransferStore.js';
import { createClipboardService } from '../features/clipboard/services/ClipboardService.js';
import { createClipboardStore } from '../features/clipboard/store/clipboardStore.js';
import { createPresentationService } from '../features/presentation/services/PresentationService.js';
import { createPresentationStore } from '../features/presentation/store/presentationStore.js';
import { createBrowserService } from '../features/browser/services/BrowserService.js';
import { createLauncherService } from '../features/launcher/services/LauncherService.js';
import { createLauncherStore } from '../features/launcher/store/launcherStore.js';
import { createGamepadService } from '../features/gamepad/services/GamepadService.js';
import { createGamepadStore } from '../features/gamepad/store/gamepadStore.js';
import { createPowerControlService } from '../features/power/services/PowerControlService.js';
import { en } from '../translations/en.js';
import { am } from '../translations/am.js';

function createMockManager(transport = TRANSPORT_TYPES.WIFI, responder) {
  return {
    getConnectionInfo: () => ({
      connectionStatus: CONNECTION_STATUS.CONNECTED,
      activeTransport: transport,
    }),
    sendCommand: (cmd) => responder(cmd),
    sendFileCommand: async (cmd) => {
      if (transport !== TRANSPORT_TYPES.WIFI) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'files.errors.wifiRequired',
        };
      }
      return responder(cmd);
    },
    disconnect: async () => ({ ok: true }),
  };
}

test('VoiceCommandParser maps English & Amharic phrases to allowlisted intents and rejects arbitrary text', () => {
  const enTouch = parseVoiceCommand('Open Touchpad!', 'en');
  assert.equal(enTouch.matched, true);
  assert.equal(enTouch.intent, VOICE_INTENT_TYPES.OPEN_TOUCHPAD);
  assert.equal(enTouch.requiresConfirmation, false);

  const enDisconnect = parseVoiceCommand('disconnect pc', 'en');
  assert.equal(enDisconnect.matched, true);
  assert.equal(enDisconnect.intent, VOICE_INTENT_TYPES.DISCONNECT_PC);
  assert.equal(enDisconnect.requiresConfirmation, true);

  const amVolUp = parseVoiceCommand('ድምጽ ጨምር', 'am');
  assert.equal(amVolUp.matched, true);
  assert.equal(amVolUp.intent, VOICE_INTENT_TYPES.VOLUME_UP);

  const arbitrary = parseVoiceCommand('run rm -rf / on my pc right now', 'en');
  assert.equal(arbitrary.matched, false);
  assert.equal(arbitrary.intent, null);

  const sr = createSpeechRecognitionService({ platformOs: 'android', nativeModule: null });
  const avail = sr.checkAvailability();
  assert.equal(avail.available, false);
  assert.equal(avail.requiresDevBuild, true);
  assert.equal(avail.reasonKey, 'voice.errors.devBuildRequired');
});

test('FileValidationService base64 codec and FileTransferStore enforce Wi-Fi only and upload/download safely', async () => {
  const sampleBytes = new Uint8Array([0, 1, 2, 127, 128, 255, 65, 66, 67, 68]);
  const b64 = encodeUint8ArrayToBase64(sampleBytes);
  const decoded = decodeBase64ToUint8Array(b64);
  assert.deepEqual(decoded, sampleBytes);
  assert.equal(splitBase64IntoChunks(b64, 4).join(''), b64);

  const badUpload = validateClientUploadCandidate({ fileName: '../evil.txt', size: 10 });
  assert.equal(badUpload.ok, false);

  // Bluetooth transport rejected cleanly
  const bleManager = createMockManager(TRANSPORT_TYPES.BLUETOOTH, async () => ({ ok: true }));
  const bleStore = createFileTransferStore(createFileTransferService(bleManager));
  const bleRes = await bleStore.getState().refreshAll();
  assert.equal(bleRes.ok, false);
  assert.equal(bleStore.getState().error, 'files.errors.wifiRequired');

  // Wi-Fi upload & download roundtrip
  const storedFiles = new Map();
  const wifiManager = createMockManager(TRANSPORT_TYPES.WIFI, async (cmd) => {
    switch (cmd.type) {
      case FILE_COMMAND_TYPES.LIST:
        return {
          ok: true,
          transferData: {
            transferDir: 'C:\\Users\\PC\\Downloads\\PCRemoteConnect',
            maxFileBytes: 1024 * 1024,
            files: Array.from(storedFiles.entries()).map(([fileName, b64Data]) => ({
              fileName,
              size: decodeBase64ToUint8Array(b64Data).byteLength,
              modifiedAt: new Date().toISOString(),
            })),
          },
        };
      case FILE_COMMAND_TYPES.HISTORY:
        return { ok: true, transferData: { history: [] } };
      case FILE_COMMAND_TYPES.UPLOAD_INIT:
        return { ok: true, transferData: { transferId: 'up-1', totalChunks: 1 } };
      case FILE_COMMAND_TYPES.UPLOAD_CHUNK:
        storedFiles.set('hello.txt', cmd.payload.dataBase64);
        return { ok: true, transferData: { receivedBytes: decodeBase64ToUint8Array(cmd.payload.dataBase64).byteLength } };
      case FILE_COMMAND_TYPES.UPLOAD_COMPLETE:
        return { ok: true, transferData: { fileName: 'hello.txt', size: 10 } };
      case FILE_COMMAND_TYPES.DOWNLOAD_INIT:
        return { ok: true, transferData: { transferId: 'dn-1', size: 10, totalChunks: 1 } };
      case FILE_COMMAND_TYPES.DOWNLOAD_CHUNK:
        return { ok: true, transferData: { dataBase64: storedFiles.get('hello.txt'), eof: true } };
      default:
        return { ok: false };
    }
  });

  const svc = createFileTransferService(wifiManager);
  const up = await svc.uploadAsset({ name: 'hello.txt', size: 10, base64: b64 });
  assert.equal(up.ok, true);
  const dn = await svc.downloadRemoteFile('hello.txt', { shareAfterSave: false });
  assert.equal(dn.ok, true);
  assert.equal(dn.base64, b64);
});

test('Clipboard, Presentation, Browser, Launcher, Gamepad, and Power services/stores validate and dispatch cleanly', async () => {
  let clip = '';
  const sent = [];
  const manager = createMockManager(TRANSPORT_TYPES.WIFI, async (cmd) => {
    sent.push(cmd);
    if (cmd.type === CLIPBOARD_COMMAND_TYPES.GET) {
      return { ok: true, clipboardData: { text: 'PC Clipboard Text', truncated: false, syncedAt: '2026-01-01T00:00:00Z' } };
    }
    if (cmd.type === LAUNCHER_COMMAND_TYPES.LIST) {
      return {
        ok: true,
        appList: [{ appId: 'notepad', name: 'Notepad', executablePath: 'C:\\Windows\\System32\\notepad.exe' }],
      };
    }
    return { ok: true };
  });

  // Clipboard toggle gate
  const clipSvc = createClipboardService(manager, {
    clipboard: {
      getStringAsync: async () => clip,
      setStringAsync: async (t) => {
        clip = t;
      },
    },
  });
  const clipStore = createClipboardStore(clipSvc);
  clipStore.getState().setSyncEnabled(false);
  assert.equal((await clipStore.getState().pullFromPC()).ok, false);
  assert.equal(clipStore.getState().error, 'clipboard.errors.syncDisabled');
  clipStore.getState().setSyncEnabled(true);
  assert.equal((await clipStore.getState().pullFromPC()).ok, true);
  assert.equal(clip, 'PC Clipboard Text');

  // Presentation store state
  const presStore = createPresentationStore(createPresentationService(manager));
  await presStore.getState().startSlideshow();
  assert.equal(presStore.getState().presenting, true);
  assert.equal(presStore.getState().timerRunning, true);
  await presStore.getState().toggleBlackScreen();
  assert.equal(presStore.getState().blackScreen, true);
  await presStore.getState().endSlideshow();
  assert.equal(presStore.getState().presenting, false);

  // Browser close tab flag
  const browserSvc = createBrowserService(manager);
  await browserSvc.closeTab(true);
  assert.equal(sent.at(-1).type, BROWSER_COMMAND_TYPES.CLOSE_TAB);
  assert.equal(sent.at(-1).payload.confirmed, true);

  // Launcher store rejects blocked shell shortcuts client-side too
  const launcherSvc = createLauncherService(manager);
  const launcherStore = createLauncherStore(launcherSvc);
  const badShortcut = await launcherStore.getState().addShortcut({
    name: 'PowerShell',
    executablePath: 'C:\\Windows\\System32\\powershell.exe',
    confirmExplicit: true,
  });
  assert.equal(badShortcut.ok, false);
  await launcherStore.getState().refreshApps();
  assert.equal(launcherStore.getState().apps.length, 1);

  // Gamepad store + releaseAll
  const gpStore = createGamepadStore(createGamepadService(manager));
  await gpStore.getState().pressButton('a');
  assert.deepEqual(gpStore.getState().pressedButtons, ['a']);
  await gpStore.getState().releaseAll();
  assert.deepEqual(gpStore.getState().pressedButtons, []);
  assert.equal(sent.at(-1).type, GAMEPAD_COMMAND_TYPES.RELEASE_ALL);

  // Power service enforces confirmation
  const powerSvc = createPowerControlService(manager);
  const unconfPower = await powerSvc.restartPc(false);
  assert.equal(unconfPower.ok, false);
  assert.equal(unconfPower.messageKey, 'power.errors.confirmationRequired');
  const okPower = await powerSvc.lockPc(true);
  assert.equal(okPower.ok, true);
  assert.equal(sent.at(-1).type, POWER_COMMAND_TYPES.LOCK);
});

test('English and Amharic translation dictionaries have full Stage 10 key parity', () => {
  function collectLeafKeys(obj, prefix = '') {
    const keys = [];
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        keys.push(...collectLeafKeys(v, next));
      } else {
        keys.push(next);
      }
    }
    return keys;
  }

  const enKeys = new Set(collectLeafKeys(en));
  const amKeys = new Set(collectLeafKeys(am));
  const missingInAm = Array.from(enKeys).filter((k) => !amKeys.has(k));
  const missingInEn = Array.from(amKeys).filter((k) => !enKeys.has(k));

  assert.deepEqual(missingInAm, [], `Missing keys in am.js: ${missingInAm.join(', ')}`);
  assert.deepEqual(missingInEn, [], `Missing keys in en.js: ${missingInEn.join(', ')}`);
});
