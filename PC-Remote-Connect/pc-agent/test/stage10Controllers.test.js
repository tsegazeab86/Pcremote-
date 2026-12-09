import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { WebSocket } from 'ws';
import {
  BLE_ADAPTER_STATES,
  BLE_COMMAND_CHAR_UUID,
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_RESPONSE_CHAR_UUID,
  BROWSER_COMMAND_TYPES,
  BleFrameReassembler,
  CLIPBOARD_COMMAND_TYPES,
  ERROR_CODES,
  FILE_COMMAND_TYPES,
  GAMEPAD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MAX_CLIPBOARD_TEXT_LENGTH,
  MESSAGE_TYPES,
  POWER_COMMAND_TYPES,
  PRESENTATION_COMMAND_TYPES,
  PROTOCOL_VERSION,
  createProtocolEnvelope,
  decryptSessionMessage,
  deriveSessionKey,
  deriveSharedSecret,
  encodeBase64,
  encryptSessionMessage,
  fragmentBlePayload,
  generateIdentityKeyPair,
  randomBytes,
} from '@pc-remote-connect/shared';
import { ClipboardController } from '../src/controllers/ClipboardController.js';
import { PresentationController } from '../src/controllers/PresentationController.js';
import { BrowserController } from '../src/controllers/BrowserController.js';
import { AppLauncherController } from '../src/controllers/AppLauncherController.js';
import { GamepadController } from '../src/controllers/GamepadController.js';
import { PowerController } from '../src/controllers/PowerController.js';
import { FileTransferManager, resolveConfinedTransferPath } from '../src/files/FileTransferManager.js';
import { createPCWebSocketServer } from '../src/server/WebSocketServer.js';
import { createPCBluetoothServer } from '../src/transports/BluetoothServer.js';

function createTempDir(prefix = 'pcr-stage10-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createRecordingInputDriver() {
  const batches = [];
  return {
    batches,
    isSupported: () => true,
    dispatchInputs(inputs) {
      batches.push(inputs);
      return { ok: true, sent: inputs.length };
    },
  };
}

function waitForCondition(predicate, timeoutMs = 4000, description = 'condition') {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      try {
        const result = predicate();
        if (result) return resolve(result);
      } catch (err) {
        return reject(err);
      }
      if (Date.now() - startedAt >= timeoutMs) {
        return reject(new Error(`Timed out waiting for ${description}`));
      }
      setTimeout(check, 15);
    };
    check();
  });
}

async function openPairedWifiClient({ server, port, deviceId, deviceName }) {
  const { activePairing } = await server.pairingManager.startPairing();
  const keys = generateIdentityKeyPair();
  const clientNonce = encodeBase64(randomBytes(24));

  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });

  const messages = [];
  ws.on('message', (data) => {
    messages.push(JSON.parse(Buffer.from(data).toString('utf8')));
  });

  ws.send(
    JSON.stringify(
      createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId,
        deviceName,
        clientPublicKey: keys.publicKey,
        clientNonce,
        pairingCode: activePairing.pairingCode,
      })
    )
  );

  const pendingReq = await waitForCondition(
    () => server.getStateSnapshot().pairing.pendingRequests.find((p) => p.deviceId === deviceId),
    3000,
    'pending pairing request'
  );
  server.pairingManager.approvePendingRequest(pendingReq.requestId);

  const approveMsg = await waitForCondition(
    () => messages.find((m) => m.type === MESSAGE_TYPES.PAIR_APPROVE),
    3000,
    'PAIR_APPROVE'
  );

  const sharedSecret = deriveSharedSecret(approveMsg.payload.pcIdentity.pcPublicKey, keys.secretKey);
  const sessionKey = deriveSessionKey(
    sharedSecret,
    clientNonce,
    approveMsg.payload.serverNonce,
    approveMsg.payload.pairingId
  );

  let seq = 1;
  let lastSeenInSeq = 0;
  const decryptedEnvelopes = [];

  ws.on('message', (raw) => {
    const env = JSON.parse(Buffer.from(raw).toString('utf8'));
    if (env.type === MESSAGE_TYPES.ENCRYPTED_ENVELOPE) {
      const dec = decryptSessionMessage(sessionKey, env.payload, lastSeenInSeq);
      if (dec.ok) {
        lastSeenInSeq = dec.seq;
        decryptedEnvelopes.push(dec.data);
      }
    }
  });

  async function sendAndAwaitResult(messageType, payload) {
    const inner = createProtocolEnvelope(messageType, payload);
    const enc = encryptSessionMessage(sessionKey, seq++, inner);
    ws.send(JSON.stringify(createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, enc)));
    return waitForCondition(
      () =>
        decryptedEnvelopes.find(
          (m) => m.type === MESSAGE_TYPES.COMMAND_RESULT && m.payload?.requestId === inner.id
        ),
      3000,
      `COMMAND_RESULT for ${messageType}`
    );
  }

  return { ws, sendAndAwaitResult, decryptedEnvelopes };
}

test('ClipboardController syncs text safely via driver and enforces max character cap', () => {
  let clip = 'Initial PC Clipboard';
  const ctrl = new ClipboardController({
    isSupported: () => true,
    getText: () => ({ ok: true, text: clip, truncated: false }),
    setText: (text) => {
      clip = text;
      return { ok: true, length: text.length };
    },
  });

  const getRes = ctrl.execute({ type: CLIPBOARD_COMMAND_TYPES.GET });
  assert.equal(getRes.ok, true);
  assert.equal(getRes.clipboardData.text, 'Initial PC Clipboard');

  const setRes = ctrl.execute({
    type: CLIPBOARD_COMMAND_TYPES.SET,
    payload: { text: 'Updated from Android' },
  });
  assert.equal(setRes.ok, true);
  assert.equal(clip, 'Updated from Android');

  const oversize = ctrl.execute({
    type: CLIPBOARD_COMMAND_TYPES.SET,
    payload: { text: 'z'.repeat(MAX_CLIPBOARD_TEXT_LENGTH + 1) },
  });
  assert.equal(oversize.ok, false);
  assert.equal(oversize.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);
});

test('PresentationController and BrowserController dispatch deterministic inputs and gate CLOSE_TAB behind confirmation', () => {
  const inputDriver = createRecordingInputDriver();
  const pres = new PresentationController(inputDriver);
  const browser = new BrowserController(inputDriver);

  assert.equal(pres.execute({ type: PRESENTATION_COMMAND_TYPES.START }).ok, true);
  assert.equal(pres.execute({ type: PRESENTATION_COMMAND_TYPES.NEXT }).ok, true);
  assert.equal(pres.execute({ type: PRESENTATION_COMMAND_TYPES.BLACK_SCREEN }).ok, true);
  assert.equal(inputDriver.batches.length, 3);

  const unconfirmedClose = browser.execute({
    type: BROWSER_COMMAND_TYPES.CLOSE_TAB,
    payload: { confirmed: false },
  });
  assert.equal(unconfirmedClose.ok, false);
  assert.equal(unconfirmedClose.code, ERROR_CODES.CONFIRMATION_REQUIRED);

  const confirmedClose = browser.execute({
    type: BROWSER_COMMAND_TYPES.CLOSE_TAB,
    payload: { confirmed: true },
  });
  assert.equal(confirmedClose.ok, true);
  assert.equal(browser.execute({ type: BROWSER_COMMAND_TYPES.SCROLL_DOWN, payload: { amount: 240 } }).ok, true);
});

test('AppLauncherController enforces explicit allowlist, blocks shells, and persists validated custom shortcuts', () => {
  const dataDir = createTempDir('pcr-launcher-');
  const launchedPaths = [];
  try {
    const launcher = new AppLauncherController({
      dataDir,
      launcherDriver: {
        isSupported: () => true,
        launchExecutable: (p) => {
          launchedPaths.push(p);
          return { ok: true };
        },
      },
    });

    const initial = launcher.listApps();
    assert.ok(initial.some((a) => a.appId === 'notepad'));

    // Reject unlisted ID
    const blocked = launcher.execute(
      { type: LAUNCHER_COMMAND_TYPES.LAUNCH, payload: { appId: 'powershell' } },
      { deviceId: 'dev-1' }
    );
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, ERROR_CODES.APP_NOT_ALLOWLISTED);

    // Block shell executable shortcut
    const shellAdd = launcher.execute(
      {
        type: LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT,
        payload: {
          name: 'Shell',
          executablePath: 'C:\\Windows\\System32\\cmd.exe',
          confirmExplicit: true,
        },
      },
      { deviceId: 'dev-1' }
    );
    assert.equal(shellAdd.ok, false);
    assert.equal(shellAdd.code, ERROR_CODES.APP_NOT_ALLOWLISTED);

    // Add valid shortcut, verify persistence and launch
    const added = launcher.execute(
      {
        type: LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT,
        payload: {
          name: 'VS Code',
          executablePath: 'C:\\Program Files\\Microsoft VS Code\\Code.exe',
          confirmExplicit: true,
        },
      },
      { deviceId: 'dev-1' }
    );
    assert.equal(added.ok, true);
    const customApp = added.appList.find((a) => a.name === 'VS Code');
    assert.ok(customApp);

    const launchRes = launcher.execute(
      { type: LAUNCHER_COMMAND_TYPES.LAUNCH, payload: { appId: customApp.appId } },
      { deviceId: 'dev-1' }
    );
    assert.equal(launchRes.ok, true);
    assert.deepEqual(launchedPaths, ['C:\\Program Files\\Microsoft VS Code\\Code.exe']);

    // Reload from disk and verify custom shortcut persisted
    const reloaded = new AppLauncherController({ dataDir });
    assert.ok(reloaded.listApps().some((a) => a.appId === customApp.appId));

    // Remove shortcut
    const removed = reloaded.execute(
      { type: LAUNCHER_COMMAND_TYPES.REMOVE_SHORTCUT, payload: { appId: customApp.appId } },
      { deviceId: 'dev-1' }
    );
    assert.equal(removed.ok, true);
    assert.equal(removed.appList.some((a) => a.appId === customApp.appId), false);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('GamepadController tracks held buttons/axes per session and releases all cleanly on releaseAll', () => {
  const inputDriver = createRecordingInputDriver();
  const gamepad = new GamepadController(inputDriver);
  const session = { sessionId: 'sess-gp-1' };

  gamepad.execute({ type: GAMEPAD_COMMAND_TYPES.BUTTON_DOWN, payload: { button: 'a' } }, session);
  gamepad.execute(
    { type: GAMEPAD_COMMAND_TYPES.STATE, payload: { axisX: 0.9, axisY: -0.9, sensitivity: 1 } },
    session
  );
  assert.ok(session.heldGamepadVks.size >= 3); // 'a', 'right', 'up'

  const released = gamepad.releaseAll(session);
  assert.equal(released.ok, true);
  assert.equal(session.heldGamepadVks.size, 0);
});

test('PowerController requires active session and explicit confirmation before calling Win32 power driver', () => {
  const executed = [];
  const power = new PowerController({
    isSupported: () => true,
    executePowerAction: (type) => {
      executed.push(type);
      return { ok: true, message: `Ran ${type}` };
    },
  });

  const noSess = power.execute({ type: POWER_COMMAND_TYPES.LOCK, payload: { confirmed: true } }, null);
  assert.equal(noSess.ok, false);
  assert.equal(noSess.code, ERROR_CODES.UNAUTHORIZED);

  const unconfirmed = power.execute(
    { type: POWER_COMMAND_TYPES.RESTART, payload: { confirmed: false } },
    { sessionId: 's1', deviceId: 'd1', revoked: false }
  );
  assert.equal(unconfirmed.ok, false);
  assert.equal(unconfirmed.code, ERROR_CODES.CONFIRMATION_REQUIRED);

  const ok = power.execute(
    { type: POWER_COMMAND_TYPES.LOCK, payload: { confirmed: true } },
    { sessionId: 's1', deviceId: 'd1', revoked: false }
  );
  assert.equal(ok.ok, true);
  assert.deepEqual(executed, [POWER_COMMAND_TYPES.LOCK]);
});

test('FileTransferManager confines sandbox path, blocks traversal/symlinks/overwrites, handles chunked upload/download and cleanup', () => {
  const rootDir = createTempDir('pcr-files-');
  const outsideFile = path.join(os.tmpdir(), `outside-${Date.now()}.txt`);
  fs.writeFileSync(outsideFile, 'outside secret');

  try {
    const fm = new FileTransferManager({
      transferDir: rootDir,
      maxFileBytes: 32 * 1024,
    });
    const session = { sessionId: 's-file-1', deviceId: 'dev-file-1', revoked: false };

    // Traversal blocked
    const trav = resolveConfinedTransferPath(rootDir, '../../etc/passwd');
    assert.equal(trav.ok, false);
    assert.equal(trav.code, ERROR_CODES.PATH_TRAVERSAL_BLOCKED);

    // Symlink inside sandbox pointing outside blocked
    const linkPath = path.join(rootDir, 'escape-link.txt');
    fs.symlinkSync(outsideFile, linkPath);
    const symCheck = resolveConfinedTransferPath(rootDir, 'escape-link.txt');
    assert.equal(symCheck.ok, false);
    assert.equal(symCheck.code, ERROR_CODES.PATH_TRAVERSAL_BLOCKED);

    // Oversize rejected
    const oversize = fm.handleCommand(
      {
        type: FILE_COMMAND_TYPES.UPLOAD_INIT,
        payload: { fileName: 'huge.bin', size: 64 * 1024 },
      },
      session
    );
    assert.equal(oversize.ok, false);
    assert.equal(oversize.code, ERROR_CODES.FILE_TOO_LARGE);

    // Real chunked upload (> 1 chunk) + non-overwrite protection + chunked download
    const payloadBuf = Buffer.from('PC-Remote-Connect-Payload-'.repeat(400), 'utf8'); // ~10.4 KiB
    const initUp = fm.handleCommand(
      {
        type: FILE_COMMAND_TYPES.UPLOAD_INIT,
        payload: { fileName: 'sample.txt', size: payloadBuf.byteLength },
      },
      session
    );
    assert.equal(initUp.ok, true);
    const { transferId, chunkBytes } = initUp.transferData;

    let offset = 0;
    let idx = 0;
    while (offset < payloadBuf.byteLength) {
      const slice = payloadBuf.subarray(offset, offset + chunkBytes);
      const chunkRes = fm.handleCommand(
        {
          type: FILE_COMMAND_TYPES.UPLOAD_CHUNK,
          payload: { transferId, index: idx++, dataBase64: slice.toString('base64') },
        },
        session
      );
      assert.equal(chunkRes.ok, true);
      offset += slice.byteLength;
    }

    const doneUp = fm.handleCommand(
      { type: FILE_COMMAND_TYPES.UPLOAD_COMPLETE, payload: { transferId } },
      session
    );
    assert.equal(doneUp.ok, true);
    assert.deepEqual(fs.readFileSync(path.join(rootDir, 'sample.txt')), payloadBuf);

    // Non-overwrite safety
    const dupUp = fm.handleCommand(
      {
        type: FILE_COMMAND_TYPES.UPLOAD_INIT,
        payload: { fileName: 'sample.txt', size: 5 },
      },
      session
    );
    assert.equal(dupUp.ok, false);
    assert.equal(dupUp.code, ERROR_CODES.FILE_ALREADY_EXISTS);

    // List skips symlink and .pcr-part-*
    const listed = fm.listFiles();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].fileName, 'sample.txt');

    // Download back and verify byte-exact equality
    const initDown = fm.handleCommand(
      { type: FILE_COMMAND_TYPES.DOWNLOAD_INIT, payload: { fileName: 'sample.txt' } },
      session
    );
    assert.equal(initDown.ok, true);
    const downloadedParts = [];
    for (let i = 0; i < initDown.transferData.totalChunks; i += 1) {
      const partRes = fm.handleCommand(
        {
          type: FILE_COMMAND_TYPES.DOWNLOAD_CHUNK,
          payload: { transferId: initDown.transferData.transferId, index: i },
        },
        session
      );
      assert.equal(partRes.ok, true);
      downloadedParts.push(Buffer.from(partRes.transferData.dataBase64, 'base64'));
    }
    assert.deepEqual(Buffer.concat(downloadedParts), payloadBuf);

    // Interrupted upload cleans up temp .pcr-part-* file on cleanupSession
    const abortUp = fm.handleCommand(
      {
        type: FILE_COMMAND_TYPES.UPLOAD_INIT,
        payload: { fileName: 'aborted.bin', size: 100 },
      },
      session
    );
    assert.equal(abortUp.ok, true);
    fm.cleanupSession(session.sessionId);
    const remainingTemp = fs.readdirSync(rootDir).filter((n) => n.startsWith('.pcr-part-'));
    assert.equal(remainingTemp.length, 0);
  } finally {
    fs.rmSync(rootDir, { recursive: true, force: true });
    fs.rmSync(outsideFile, { force: true });
  }
});

test('PC Agent WebSocketServer + BluetoothServer handle Stage 10 encrypted commands and block BLE file transfer', async () => {
  const dataDir = createTempDir('pcr-e2e-data-');
  const transferDir = createTempDir('pcr-e2e-files-');
  const inputDriver = createRecordingInputDriver();
  let clipboardText = 'Windows Clipboard Seed';
  const powerCalls = [];
  const launchCalls = [];

  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    transferDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    inputDriver,
    clipboardDriver: {
      isSupported: () => true,
      getText: () => ({ ok: true, text: clipboardText, truncated: false }),
      setText: (t) => {
        clipboardText = t;
        return { ok: true, length: t.length };
      },
    },
    launcherDriver: {
      isSupported: () => true,
      launchExecutable: (exe) => {
        launchCalls.push(exe);
        return { ok: true };
      },
    },
    powerDriver: {
      isSupported: () => true,
      executePowerAction: (type) => {
        powerCalls.push(type);
        return { ok: true, message: `Power ${type}` };
      },
    },
  });

  // Minimal Bleno mock to test BluetoothServer rejecting FILE_TRANSFER_COMMAND
  class MockChar {
    constructor(opts) {
      Object.assign(this, opts);
    }
  }
  MockChar.RESULT_SUCCESS = 0;
  const mockBleno = new EventEmitter();
  mockBleno.state = BLE_ADAPTER_STATES.POWERED_ON;
  mockBleno.Characteristic = MockChar;
  mockBleno.PrimaryService = class {
    constructor(opts) {
      Object.assign(this, opts);
    }
  };
  mockBleno.services = [];
  mockBleno.setServices = (svcs, cb) => {
    mockBleno.services = svcs;
    cb?.(null);
  };
  mockBleno.startAdvertising = (_n, _u, cb) => cb?.(null);
  mockBleno.stopAdvertising = (cb) => cb?.(null);
  mockBleno.disconnect = () => {};

  const bleServer = createPCBluetoothServer({
    agentServer: server,
    adapterOptions: { blenoInstance: mockBleno },
  });
  server.attachBluetoothServer(bleServer);

  let wifiClient = null;
  try {
    const { port } = await server.start();
    await bleServer.start();

    wifiClient = await openPairedWifiClient({
      server,
      port,
      deviceId: 'wifi-stage10-1',
      deviceName: 'Pixel Stage 10',
    });

    // Clipboard GET & SET
    const clipGet = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.CLIPBOARD_COMMAND, {
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.GET,
      payload: {},
    });
    assert.equal(clipGet.payload.ok, true);
    assert.equal(clipGet.payload.clipboardData.text, 'Windows Clipboard Seed');

    const clipSet = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.CLIPBOARD_COMMAND, {
      version: PROTOCOL_VERSION,
      type: CLIPBOARD_COMMAND_TYPES.SET,
      payload: { text: 'Synced from Mobile' },
    });
    assert.equal(clipSet.payload.ok, true);
    assert.equal(clipboardText, 'Synced from Mobile');

    // Presentation & Browser & Gamepad
    const presRes = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.PRESENTATION_COMMAND, {
      version: PROTOCOL_VERSION,
      type: PRESENTATION_COMMAND_TYPES.NEXT,
      payload: {},
    });
    assert.equal(presRes.payload.ok, true);

    const browserBlocked = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.BROWSER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: BROWSER_COMMAND_TYPES.CLOSE_TAB,
      payload: { confirmed: false },
    });
    assert.equal(browserBlocked.payload.ok, false);
    assert.equal(browserBlocked.payload.code, ERROR_CODES.CONFIRMATION_REQUIRED);

    const gpRes = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.GAMEPAD_COMMAND, {
      version: PROTOCOL_VERSION,
      type: GAMEPAD_COMMAND_TYPES.BUTTON_DOWN,
      payload: { button: 'x' },
    });
    assert.equal(gpRes.payload.ok, true);

    // Launcher LIST & LAUNCH
    const listRes = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.LAUNCHER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.LIST,
      payload: {},
    });
    assert.equal(listRes.payload.ok, true);
    assert.ok(listRes.payload.appList.some((a) => a.appId === 'notepad'));

    const launchRes = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.LAUNCHER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.LAUNCH,
      payload: { appId: 'notepad' },
    });
    assert.equal(launchRes.payload.ok, true);
    assert.equal(launchCalls.length, 1);

    // Power LOCK
    const lockRes = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.POWER_ACTION, {
      version: PROTOCOL_VERSION,
      type: POWER_COMMAND_TYPES.LOCK,
      payload: { confirmed: true },
    });
    assert.equal(lockRes.payload.ok, true);
    assert.deepEqual(powerCalls, [POWER_COMMAND_TYPES.LOCK]);

    // File transfer LIST over Wi-Fi works
    const fileList = await wifiClient.sendAndAwaitResult(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.LIST,
      payload: {},
    });
    assert.equal(fileList.payload.ok, true);
    assert.equal(fileList.payload.transferData.transferDir, transferDir);

    // BLE client rejects FILE_TRANSFER_COMMAND with TRANSPORT_UNAVAILABLE
    const chars = mockBleno.services[0].characteristics;
    const cmdChar = chars.find((c) => c.uuid === BLE_COMMAND_CHAR_UUID);
    const respChar = chars.find((c) => c.uuid === BLE_RESPONSE_CHAR_UUID);
    const bleNotifications = [];
    const bleReassembler = new BleFrameReassembler();
    respChar.onSubscribe('ble-h2', BLE_DEFAULT_CHUNK_BYTES, (buf) => {
      const res = bleReassembler.pushChunk(new Uint8Array(buf));
      if (res.status === 'complete') bleNotifications.push(res.payload);
    });

    const bleKeys = generateIdentityKeyPair();
    const bleNonce = encodeBase64(randomBytes(24));
    const { activePairing: blePair } = await server.pairingManager.startPairing();
    let bleMsgId = 1;
    const sendBle = (env) => {
      const { frames } = fragmentBlePayload(env, {
        msgId: bleMsgId++,
        maxChunkBytes: BLE_DEFAULT_CHUNK_BYTES,
      });
      for (const f of frames) {
        cmdChar.onWriteRequest('ble-h2', Buffer.from(f), 0, false, () => {});
      }
    };
    sendBle(
      createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId: 'ble-file-blocked',
        deviceName: 'BLE File Blocked',
        clientPublicKey: bleKeys.publicKey,
        clientNonce: bleNonce,
        pairingCode: blePair.pairingCode,
      })
    );
    const blePending = await waitForCondition(
      () => server.getStateSnapshot().pairing.pendingRequests.find((p) => p.deviceId === 'ble-file-blocked'),
      3000,
      'BLE pending'
    );
    server.pairingManager.approvePendingRequest(blePending.requestId);
    const bleApprove = await waitForCondition(
      () => bleNotifications.find((m) => m.type === MESSAGE_TYPES.PAIR_APPROVE),
      3000,
      'BLE approve'
    );
    const bleKey = deriveSessionKey(
      deriveSharedSecret(bleApprove.payload.pcIdentity.pcPublicKey, bleKeys.secretKey),
      bleNonce,
      bleApprove.payload.serverNonce,
      bleApprove.payload.pairingId
    );
    sendBle(
      createProtocolEnvelope(
        MESSAGE_TYPES.ENCRYPTED_ENVELOPE,
        encryptSessionMessage(
          bleKey,
          1,
          createProtocolEnvelope(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
            version: PROTOCOL_VERSION,
            type: FILE_COMMAND_TYPES.LIST,
            payload: {},
            requestId: 'ble-file-1',
          })
        )
      )
    );
    const bleEncResp = await waitForCondition(
      () => bleNotifications.find((m) => m.type === MESSAGE_TYPES.ENCRYPTED_ENVELOPE),
      3000,
      'BLE encrypted TRANSPORT_UNAVAILABLE reply'
    );
    const decBle = decryptSessionMessage(bleKey, bleEncResp.payload, 0);
    assert.equal(decBle.data.payload.ok, false);
    assert.equal(decBle.data.payload.code, ERROR_CODES.TRANSPORT_UNAVAILABLE);
    mockBleno.emit('disconnect', 'ble-peer', 'ble-h2');
  } finally {
    try {
      wifiClient?.ws?.close();
    } catch {
      // Ignore cleanup errors
    }
    await bleServer.stop();
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(transferDir, { recursive: true, force: true });
  }
});
