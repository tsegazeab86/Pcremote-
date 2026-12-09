import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CONNECTION_STATUS,
  MACRO_ACTION_CATEGORIES,
  MACRO_ERROR_CODES,
  MACRO_EXECUTION_STATES,
  TRANSPORT_TYPES,
} from '@pc-remote-connect/shared';
import { createPCWebSocketServer } from '../../pc-agent/src/server/WebSocketServer.js';
import { createWindowsInputDriver } from '../../pc-agent/src/controllers/WindowsInputDriver.js';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { createMobileIdentityManager } from '../services/security/mobileCryptoCore.js';
import { createMacroEngine } from '../features/macros/services/MacroEngine.js';
import { createMacroHistoryService } from '../features/macros/services/MacroHistory.js';
import {
  buildMacroExportJson,
  createMacroStorageService,
} from '../features/macros/services/MacroStorageService.js';
import {
  reorderMacroStepsList,
  validateMacroImportJson,
} from '../features/macros/services/MacroValidator.js';
import { createMacroStore } from '../features/macros/store/MacroStore.js';
import { en } from '../translations/en.js';
import { am } from '../translations/am.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: async (k) => (map.has(k) ? map.get(k) : null),
    setItem: async (k, v) => {
      map.set(k, v);
    },
    removeItem: async (k) => {
      map.delete(k);
    },
  };
}

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-stage15-macro-'));
}

function collectLeafKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test('Stage 15 EN & AM translation trees preserve 100% macro key parity', () => {
  const enKeys = collectLeafKeys(en);
  const amKeys = collectLeafKeys(am);
  assert.deepEqual(enKeys, amKeys);
  assert.ok(en.macros?.title);
  assert.ok(am.macros?.title);
});

test('MacroStore CRUD, step reordering, preset resets, history bounds (50 max), and import/export work without secrets or auto-execution', async () => {
  const storage = createMemoryStorage();
  let clipboardBuffer = '';
  const storageService = createMacroStorageService(storage, {
    getClipboard: () => ({
      setStringAsync: async (txt) => {
        clipboardBuffer = txt;
      },
    }),
  });
  const historyService = createMacroHistoryService(storage);

  let executedCount = 0;
  const mockConnMgr = {
    getConnectionInfo: () => ({
      connectionStatus: CONNECTION_STATUS.CONNECTED,
      activeTransport: TRANSPORT_TYPES.WIFI,
    }),
    subscribe: () => () => {},
    sendCommand: async () => {
      executedCount += 1;
      return { ok: true };
    },
  };

  const store = createMacroStore({
    storageService,
    historyService,
    connectionManager: mockConnMgr,
    getActivePcInfo: () => ({ deviceId: 'pc-alpha', deviceName: 'Office PC' }),
  });

  const initRes = await store.getState().initialize();
  assert.equal(initRes.macros.length, 4); // 4 starter presets

  // Create custom macro
  const created = await store.getState().saveMacro({
    name: 'Focus Routine',
    description: 'Mute media and scroll down',
    icon: 'zap',
    targetPcDeviceId: 'pc-alpha',
    targetPcName: 'Office PC',
    confirmBeforeRun: true,
    actions: [
      {
        id: 'step-a',
        category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
        label: 'Mute Audio',
        params: { command: 'media.mute' },
        delayMs: 50,
        enabled: true,
      },
      {
        id: 'step-b',
        category: MACRO_ACTION_CATEGORIES.SCROLL,
        label: 'Scroll Page',
        params: { command: 'mouse.scroll', deltaX: 0, deltaY: -120 },
        delayMs: 0,
        enabled: true,
      },
    ],
  });
  assert.equal(created.ok, true);
  assert.equal(store.getState().macros.length, 5);

  // Reorder steps
  const reordered = reorderMacroStepsList(created.macro.actions, 0, 1);
  assert.equal(reordered[0].id, 'step-b');
  await store.getState().reorderMacroSteps(created.macro.id, 0, 1);
  const edited = store.getState().macros.find((m) => m.id === created.macro.id);
  assert.equal(edited.actions[0].id, 'step-b');

  // Duplicate macro
  const dup = await store.getState().duplicateMacro(created.macro.id);
  assert.equal(dup.ok, true);
  assert.equal(store.getState().macros.length, 6);

  // Toggle enabled & disable enforcement
  await store.getState().toggleMacroEnabled(dup.macro.id);
  const blockedDisabled = await store.getState().runMacro(dup.macro.id, { confirmed: true });
  assert.equal(blockedDisabled.ok, false);
  assert.equal(blockedDisabled.messageKey, 'macros.errors.macroDisabled');

  // Export bundle contains zero credentials/secrets
  const copyRes = await store.getState().copyExportBundle([created.macro.id]);
  assert.equal(copyRes.ok, true);
  assert.ok(clipboardBuffer.includes('Focus Routine'));
  assert.equal(clipboardBuffer.includes('sessionToken'), false);

  // Malicious / malformed JSON imports MUST be rejected
  assert.equal(validateMacroImportJson('{broken-json').ok, false);
  const shellImport = validateMacroImportJson(
    JSON.stringify({
      schemaVersion: 1,
      id: 'evil-macro',
      name: 'Evil',
      actions: [
        {
          id: 'e1',
          category: 'launch_app',
          params: { appId: 'powershell' },
        },
      ],
    })
  );
  assert.equal(shellImport.ok, false);

  const secretKeyImport = validateMacroImportJson(
    JSON.stringify({
      schemaVersion: 1,
      id: 'leak-macro',
      name: 'With Secret',
      password: '123',
      actions: [
        {
          id: 's1',
          category: 'media_control',
          params: { command: 'media.play' },
        },
      ],
    })
  );
  assert.equal(secretKeyImport.ok, false);
  assert.equal(secretKeyImport.messageKey, 'macros.errors.importUnsafeContent');

  // Valid import detects duplicates and NEVER executes automatically
  const beforeImportExecCount = executedCount;
  const bundleJson = buildMacroExportJson([created.macro]);
  const preview = store.getState().previewImportJson(bundleJson);
  assert.equal(preview.ok, true);
  assert.equal(preview.conflicts.length, 1);
  assert.equal(preview.autoExecute, false);

  const commit = await store.getState().commitImportMacros(preview.macros, 'rename_copy');
  assert.equal(commit.ok, true);
  assert.equal(commit.importedCount, 1);
  assert.equal(commit.autoExecute, false);
  assert.equal(executedCount, beforeImportExecCount);

  // Delete macro
  await store.getState().deleteMacro(dup.macro.id);
  assert.equal(
    store.getState().macros.some((m) => m.id === dup.macro.id),
    false
  );

  // History stays bounded to 50 records max
  for (let i = 0; i < 55; i += 1) {
    await historyService.appendRecord({
      id: `hist-${i}`,
      macroId: created.macro.id,
      macroName: `Run #${i}`,
      targetPcDeviceId: 'pc-alpha',
      targetPcName: 'Office PC',
      status: MACRO_EXECUTION_STATES.COMPLETED,
      completedSteps: 1,
      totalSteps: 1,
      errorCode: null,
      errorMessageKey: null,
      durationMs: 12,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
    });
  }
  const boundedHistory = await historyService.loadHistory();
  assert.equal(boundedHistory.length, 50);
  await store.getState().clearHistory();
  assert.equal(store.getState().history.length, 0);
});

test('MacroEngine enforces Target PC binding, step timeout, pause/resume, Stop cancellation, and confirmation gating', async () => {
  const dispatched = [];
  let activePc = { deviceId: 'pc-office', deviceName: 'Office Workstation' };

  const slowConn = {
    getConnectionInfo: () => ({
      connectionStatus: CONNECTION_STATUS.CONNECTED,
      activeTransport: TRANSPORT_TYPES.WIFI,
    }),
    subscribe: () => () => {},
    sendCommand: async (cmd) => {
      dispatched.push(cmd.type);
      if (cmd.type === 'keyboard.text') {
        await new Promise((r) => setTimeout(r, 1400));
      }
      return { ok: true };
    },
  };

  const store = createMacroStore({
    storageService: createMacroStorageService(createMemoryStorage()),
    historyService: createMacroHistoryService(createMemoryStorage()),
    connectionManager: slowConn,
    getActivePcInfo: () => activePc,
  });
  await store.getState().initialize();

  // Target PC mismatch MUST block execution
  const wrongPcMacro = {
    id: 'pc-specific',
    name: 'Home Only',
    icon: 'zap',
    isPreset: false,
    targetPcDeviceId: 'pc-home',
    targetPcName: 'Home PC',
    enabled: true,
    confirmBeforeRun: false,
    actions: [
      {
        id: 'm1',
        category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
        label: 'Play',
        params: { command: 'media.play' },
        delayMs: 0,
        enabled: true,
      },
    ],
  };
  await store.getState().saveMacro(wrongPcMacro);
  const mismatchRes = await store.getState().runMacro('pc-specific', { confirmed: true });
  assert.equal(mismatchRes.ok, false);
  assert.equal(mismatchRes.code, MACRO_ERROR_CODES.WRONG_TARGET_PC);

  // Confirmation requirement check before execution
  const sensitiveMacro = {
    id: 'sensitive-run',
    name: 'Sensitive Macro',
    icon: 'zap',
    isPreset: false,
    targetPcDeviceId: 'any',
    enabled: true,
    confirmBeforeRun: false,
    actions: [
      {
        id: 'k1',
        category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
        label: 'Close Window',
        params: { shortcutId: 'alt+f4' },
        delayMs: 0,
        enabled: true,
      },
    ],
  };
  await store.getState().saveMacro(sensitiveMacro);
  await store.getState().updateSettings({ confirmBeforeRun: false, confirmSensitiveOnly: true });
  const unconfirmed = await store.getState().runMacro('sensitive-run');
  assert.equal(unconfirmed.requiresConfirmation, true);

  // Pause -> Resume -> Complete workflow
  const engine = createMacroEngine({
    connectionManager: slowConn,
    getActivePcInfo: () => activePc,
    onNavigate: async () => {},
  });

  const twoStep = {
    id: 'two-step',
    name: 'Pause Resume Test',
    icon: 'zap',
    isPreset: false,
    targetPcDeviceId: 'any',
    enabled: true,
    confirmBeforeRun: false,
    actions: [
      {
        id: 'p1',
        category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
        label: 'Play',
        params: { command: 'media.play' },
        delayMs: 60,
        enabled: true,
      },
      {
        id: 'p2',
        category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
        label: 'Vol Up',
        params: { command: 'media.volumeUp' },
        delayMs: 0,
        enabled: true,
      },
    ],
  };

  let sawPaused = false;
  const runPromise = engine.executeMacro(twoStep, {
    onProgress: (ev) => {
      if (ev.completedSteps === 1 && ev.status === MACRO_EXECUTION_STATES.RUNNING && !sawPaused) {
        engine.pause();
        sawPaused = true;
        setTimeout(() => engine.resume(), 50);
      }
    },
  });
  const pausedResult = await runPromise;
  assert.equal(pausedResult.ok, true);
  assert.equal(sawPaused, true);

  // Immediate Stop Macro cancellation mid-delay
  const cancelMacro = {
    id: 'cancel-macro',
    name: 'Long Delay Macro',
    icon: 'zap',
    isPreset: false,
    targetPcDeviceId: 'any',
    enabled: true,
    confirmBeforeRun: false,
    actions: [
      {
        id: 'c1',
        category: MACRO_ACTION_CATEGORIES.MOUSE_CLICK,
        label: 'Click',
        params: { command: 'mouse.click' },
        delayMs: 5000,
        enabled: true,
      },
      {
        id: 'c2',
        category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
        label: 'Stop',
        params: { command: 'media.stop' },
        delayMs: 0,
        enabled: true,
      },
    ],
  };
  let stopQueued = false;
  const cancelPromise = engine.executeMacro(cancelMacro, {
    onProgress: (ev) => {
      if (
        !stopQueued &&
        ev.status === MACRO_EXECUTION_STATES.RUNNING &&
        ev.completedSteps === 1
      ) {
        stopQueued = true;
        setTimeout(() => engine.stop(), 20);
      }
    },
  });
  const cancelRes = await cancelPromise;
  assert.equal(cancelRes.status, MACRO_EXECUTION_STATES.CANCELLED);
  assert.equal(cancelRes.completedSteps, 1);

  // Per-step timeout failure
  const timeoutMacro = {
    id: 'timeout-macro',
    name: 'Slow Step',
    icon: 'zap',
    isPreset: false,
    targetPcDeviceId: 'any',
    enabled: true,
    confirmBeforeRun: false,
    actions: [
      {
        id: 't1',
        category: MACRO_ACTION_CATEGORIES.TEXT_INPUT,
        label: 'Type Slow',
        params: { text: 'hello' },
        delayMs: 0,
        enabled: true,
      },
    ],
  };
  const timeoutRes = await engine.executeMacro(timeoutMacro, { stepTimeoutMs: 1000 });
  assert.equal(timeoutRes.ok, false);
  assert.equal(timeoutRes.status, MACRO_EXECUTION_STATES.FAILED);
  assert.equal(timeoutRes.errorCode, MACRO_ERROR_CODES.STEP_TIMEOUT);
});

test('End-to-end MacroEngine -> WiFiTransport -> live PC Agent executes multi-step sequence and aborts immediately on session revocation', async () => {
  const dataDir = createTempDir();
  const capturedInputs = [];
  const mockDriver = createWindowsInputDriver({
    sendInputs: (inputs) => {
      capturedInputs.push(...inputs);
      return inputs.length;
    },
  });

  const pcServer = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    inputDriver: mockDriver,
  });

  const identityManager = createMobileIdentityManager({ deviceName: 'Stage 15 Loopback Phone' });
  const manager = createConnectionManager({
    wifiOptions: {
      identityManager,
      getNetworkContext: async () => ({
        ipAddress: '127.0.0.1',
        isConnected: true,
        type: 'WIFI',
      }),
    },
  });

  try {
    const { port } = await pcServer.start();
    const { activePairing } = await pcServer.pairingManager.startPairing();

    const pairPromise = manager.pair({
      transport: TRANSPORT_TYPES.WIFI,
      host: '127.0.0.1',
      port,
      tls: false,
      pairingId: activePairing.pairingId,
      pairingCode: activePairing.pairingCode,
      pcDeviceId: activePairing.qrPayload.pcDeviceId,
      pcPublicKey: activePairing.qrPayload.pcPublicKey,
      timeoutMs: 8000,
    });

    for (let i = 0; i < 40; i += 1) {
      const pending = pcServer.getStateSnapshot().pairing.pendingRequests;
      if (pending.length > 0) {
        pcServer.pairingManager.approvePendingRequest(pending[0].requestId);
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }

    const paired = await pairPromise;
    assert.equal(paired.ok, true);

    const store = createMacroStore({
      storageService: createMacroStorageService(createMemoryStorage()),
      historyService: createMacroHistoryService(createMemoryStorage()),
      connectionManager: manager,
      getActivePcInfo: () => paired.pcInfo,
    });
    await store.getState().initialize();

    const liveNavRoutes = [];
    store.getState().setNavigator((route) => liveNavRoutes.push(route));

    // Execute live multi-step macro: mouse click -> keyboard shortcut -> local screen navigate
    const liveMacro = {
      id: 'live-e2e-macro',
      name: 'Live Loopback Workflow',
      icon: 'zap',
      isPreset: false,
      targetPcDeviceId: paired.pcInfo.deviceId,
      targetPcName: paired.pcInfo.deviceName,
      enabled: true,
      confirmBeforeRun: false,
      actions: [
        {
          id: 'l1',
          category: MACRO_ACTION_CATEGORIES.MOUSE_CLICK,
          label: 'Left Click',
          params: { command: 'mouse.click' },
          delayMs: 30,
          enabled: true,
        },
        {
          id: 'l2',
          category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
          label: 'Copy Shortcut',
          params: { shortcutId: 'ctrl+c' },
          delayMs: 30,
          enabled: true,
        },
        {
          id: 'l3',
          category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
          label: 'Open Media Screen',
          params: { route: '/more/media' },
          delayMs: 0,
          enabled: true,
        },
      ],
    };

    const runRes = await store.getState().runMacro(liveMacro, { confirmed: true });
    assert.equal(runRes.ok, true);
    assert.equal(runRes.status, MACRO_EXECUTION_STATES.COMPLETED);
    assert.equal(runRes.completedSteps, 3);
    assert.deepEqual(liveNavRoutes, ['/more/media']);
    assert.ok(capturedInputs.length >= 4);

    // Execute another macro and stop/revoke all connections mid-delay -> immediate REVOKED abort
    const longMacro = {
      id: 'live-revoke-abort',
      name: 'Revoke Guard Workflow',
      icon: 'zap',
      isPreset: false,
      targetPcDeviceId: 'any',
      enabled: true,
      confirmBeforeRun: false,
      actions: [
        {
          id: 'r1',
          category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
          label: 'Media Toggle',
          params: { command: 'media.toggle' },
          delayMs: 4000,
          enabled: true,
        },
        {
          id: 'r2',
          category: MACRO_ACTION_CATEGORIES.MOUSE_CLICK,
          label: 'Should Never Run',
          params: { command: 'mouse.rightClick' },
          delayMs: 0,
          enabled: true,
        },
      ],
    };

    const revokeRunPromise = store.getState().runMacro(longMacro, { confirmed: true });
    setTimeout(() => {
      pcServer.stopAllConnections('owner_revoked_macro_test');
    }, 120);

    const revokeResult = await revokeRunPromise;
    assert.equal(revokeResult.ok, false);
    assert.equal(revokeResult.status, MACRO_EXECUTION_STATES.REVOKED);
    assert.equal(revokeResult.completedSteps, 1);
  } finally {
    await manager.disconnect();
    await pcServer.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
