import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import {
  BLE_ADAPTER_STATES,
  BLE_COMMAND_CHAR_UUID,
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_RESPONSE_CHAR_UUID,
  BLE_STATUS_CHAR_UUID,
  BleFrameReassembler,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  computeAuthProof,
  createProtocolEnvelope,
  decryptSessionMessage,
  deriveSessionKey,
  deriveSharedSecret,
  encodeBase64,
  encryptSessionMessage,
  fragmentBlePayload,
  generateIdentityKeyPair,
  randomBytes,
  verifyAuthProof,
} from '@pc-remote-connect/shared';
import { createPCWebSocketServer } from '../src/server/WebSocketServer.js';
import { createPCBluetoothServer } from '../src/transports/BluetoothServer.js';
import { createBluetoothAdapter } from '../src/transports/BluetoothAdapter.js';
import { createAdminControlServer } from '../src/server/AdminControlServer.js';
import { createWindowsInputDriver } from '../src/controllers/WindowsInputDriver.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-ble-agent-'));
}

function createMockBleno(initialState = BLE_ADAPTER_STATES.POWERED_ON) {
  class MockCharacteristic {
    constructor(opts) {
      Object.assign(this, opts);
    }
  }
  MockCharacteristic.RESULT_SUCCESS = 0;
  MockCharacteristic.RESULT_INVALID_OFFSET = 7;
  MockCharacteristic.RESULT_ATTR_NOT_LONG = 11;
  MockCharacteristic.RESULT_UNLIKELY_ERROR = 14;

  class MockPrimaryService {
    constructor(opts) {
      Object.assign(this, opts);
    }
  }

  const bleno = new EventEmitter();
  bleno.state = initialState;
  bleno.Characteristic = MockCharacteristic;
  bleno.PrimaryService = MockPrimaryService;
  bleno.services = [];
  bleno.advertisingName = null;
  bleno.advertisingUuids = [];
  bleno.setServices = (services, cb) => {
    bleno.services = services;
    cb?.(null);
  };
  bleno.startAdvertising = (name, uuids, cb) => {
    bleno.advertisingName = name;
    bleno.advertisingUuids = uuids;
    cb?.(null);
  };
  bleno.stopAdvertising = (cb) => {
    bleno.advertisingName = null;
    bleno.advertisingUuids = [];
    cb?.(null);
  };
  bleno.disconnect = (handle) => {
    bleno.emit('disconnect', 'ble:peer', handle);
  };
  return bleno;
}

function getChars(bleno) {
  const chars = bleno.services[0]?.characteristics || [];
  return {
    cmdChar: chars.find((c) => c.uuid === BLE_COMMAND_CHAR_UUID),
    respChar: chars.find((c) => c.uuid === BLE_RESPONSE_CHAR_UUID),
    statusChar: chars.find((c) => c.uuid === BLE_STATUS_CHAR_UUID),
  };
}

let nextTestMsgId = 1;
function writeEnvelopeToChar(cmdChar, handle, envelope, chunkBytes = BLE_DEFAULT_CHUNK_BYTES) {
  const { frames } = fragmentBlePayload(envelope, { msgId: nextTestMsgId++, maxChunkBytes: chunkBytes });
  for (const frame of frames) {
    cmdChar.onWriteRequest(handle, Buffer.from(frame), 0, false, (resCode) => {
      assert.equal(resCode, 0);
    });
  }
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
        return reject(new Error(`Timed out waiting for ${description} after ${timeoutMs}ms`));
      }
      setTimeout(check, 15);
    };
    check();
  });
}

test('BluetoothAdapter safely reports unavailable without crashing when native BLE backend cannot load', async () => {
  const adapter = createBluetoothAdapter({ disableNativeLoad: true });
  const loadRes = adapter.loadNativePeripheral();
  assert.equal(loadRes.ok, false);
  const report = adapter.getCapabilityReport();
  assert.equal(report.available, false);
  assert.equal(report.adapterState, BLE_ADAPTER_STATES.UNSUPPORTED);
});

test('PC Agent BLE GATT Server enforces pairing, blocks pre-auth & plaintext injection, dispatches commands, releases modifiers on disconnect, and honors Admin API', async () => {
  const dataDir = createTempDir();
  const capturedInputs = [];
  const mockDriver = createWindowsInputDriver({
    sendInputs: (inputs) => {
      capturedInputs.push(...inputs);
      return inputs.length;
    },
  });

  const wsServer = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    inputDriver: mockDriver,
  });

  const mockBleno = createMockBleno(BLE_ADAPTER_STATES.POWERED_ON);
  const bleServer = createPCBluetoothServer({
    agentServer: wsServer,
    adapterOptions: { blenoInstance: mockBleno },
  });
  wsServer.attachBluetoothServer(bleServer);

  const adminServer = createAdminControlServer(wsServer, bleServer);

  try {
    await wsServer.start();
    const startRes = await bleServer.start();
    assert.equal(startRes.started, true);
    assert.equal(startRes.advertising, true);

    const { cmdChar, respChar, statusChar } = getChars(mockBleno);
    assert.ok(cmdChar && respChar && statusChar);

    // Check public status characteristic exposes non-sensitive fields only
    let statusBuf = null;
    statusChar.onReadRequest('h1', 0, (code, buf) => {
      assert.equal(code, 0);
      statusBuf = buf;
    });
    const statusJson = JSON.parse(statusBuf.toString('utf8'));
    assert.equal(statusJson.pcDeviceId, wsServer.getStateSnapshot().pcDeviceId);
    assert.equal('pcPublicKey' in statusJson, false);

    // Subscribe to notifications for peer 'h1'
    const reassembler = new BleFrameReassembler();
    const notifications = [];
    let consumedCount = 0;
    const waitForNextNotification = async (predicate, label) => {
      const startIdx = consumedCount;
      const matched = await waitForCondition(() => {
        for (let i = startIdx; i < notifications.length; i += 1) {
          if (predicate(notifications[i])) {
            consumedCount = i + 1;
            return notifications[i];
          }
        }
        return null;
      }, 4000, label);
      return matched;
    };

    respChar.onSubscribe('h1', BLE_DEFAULT_CHUNK_BYTES, (buf) => {
      const res = reassembler.pushChunk(new Uint8Array(buf));
      if (res.status === 'complete') notifications.push(res.payload);
    });

    // 1. Pre-auth command MUST be blocked
    writeEnvelopeToChar(
      cmdChar,
      'h1',
      createProtocolEnvelope(MESSAGE_TYPES.MOUSE_MOVE, {
        type: MOUSE_COMMAND_TYPES.MOVE,
        payload: { deltaX: 25, deltaY: 10 },
      })
    );
    const preAuthErr = await waitForNextNotification(
      (msg) => msg?.type === MESSAGE_TYPES.ERROR,
      'pre-auth ERROR'
    );
    assert.equal(preAuthErr.payload?.code, ERROR_CODES.UNAUTHORIZED);
    assert.equal(capturedInputs.length, 0);

    // 2. Real pairing + wrong code rejection
    const { activePairing } = await wsServer.pairingManager.startPairing();
    const clientKeys = generateIdentityKeyPair();
    const clientNonce = encodeBase64(randomBytes(24));

    writeEnvelopeToChar(
      cmdChar,
      'h1',
      createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId: 'android-ble-test-1',
        deviceName: 'Pixel Test BLE',
        clientPublicKey: clientKeys.publicKey,
        clientNonce,
        pairingCode: 'WRONG999',
      })
    );
    const rejectEnv = await waitForNextNotification(
      (msg) => msg?.type === MESSAGE_TYPES.PAIR_REJECT,
      'PAIR_REJECT'
    );
    assert.equal(rejectEnv.type, MESSAGE_TYPES.PAIR_REJECT);

    // 3. Valid manual BLE pairing -> PAIR_PENDING -> owner approve -> PAIR_APPROVE
    writeEnvelopeToChar(
      cmdChar,
      'h1',
      createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId: 'android-ble-test-1',
        deviceName: 'Pixel Test BLE',
        clientPublicKey: clientKeys.publicKey,
        clientNonce,
        pairingCode: activePairing.pairingCode,
      })
    );
    const pendingEnv = await waitForNextNotification(
      (msg) => msg?.type === MESSAGE_TYPES.PAIR_PENDING,
      'PAIR_PENDING'
    );
    assert.equal(pendingEnv.type, MESSAGE_TYPES.PAIR_PENDING);

    const pending = wsServer.getStateSnapshot().pairing.pendingRequests;
    assert.equal(pending.length, 1);
    wsServer.pairingManager.approvePendingRequest(pending[0].requestId);

    const approveEnv = await waitForNextNotification(
      (msg) => msg?.type === MESSAGE_TYPES.PAIR_APPROVE,
      'PAIR_APPROVE'
    );
    assert.equal(approveEnv?.type, MESSAGE_TYPES.PAIR_APPROVE);
    assert.ok(approveEnv.payload.pairingId);

    const sharedSecret = deriveSharedSecret(
      approveEnv.payload.pcIdentity.pcPublicKey,
      clientKeys.secretKey
    );
    const sessionKey = deriveSessionKey(
      sharedSecret,
      clientNonce,
      approveEnv.payload.serverNonce,
      approveEnv.payload.pairingId
    );
    assert.equal(
      verifyAuthProof(sessionKey, 'server', clientNonce, approveEnv.payload.serverProof),
      true
    );

    // 4. Plaintext frame while authenticated MUST be rejected
    writeEnvelopeToChar(
      cmdChar,
      'h1',
      createProtocolEnvelope(MESSAGE_TYPES.MOUSE_MOVE, {
        type: MOUSE_COMMAND_TYPES.MOVE,
        payload: { deltaX: 5, deltaY: 5 },
      })
    );
    const plaintextErrEnc = await waitForNextNotification(
      (msg) => msg?.type === MESSAGE_TYPES.ENCRYPTED_ENVELOPE,
      'encrypted plaintext-rejection error'
    );
    const plaintextErr = decryptSessionMessage(sessionKey, plaintextErrEnc.payload, 0);
    assert.equal(plaintextErr.ok, true);
    assert.equal(plaintextErr.data.type, MESSAGE_TYPES.ERROR);
    assert.equal(plaintextErr.data.payload.code, ERROR_CODES.UNAUTHORIZED);

    // 5. Encrypted hold modifier + mouse + keyboard + media commands
    let seq = 1;
    const sendEnc = (type, payload) => {
      const inner = createProtocolEnvelope(type, payload);
      const encrypted = encryptSessionMessage(sessionKey, seq++, inner);
      writeEnvelopeToChar(
        cmdChar,
        'h1',
        createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted)
      );
    };

    sendEnc(MESSAGE_TYPES.KEY_PRESS, {
      type: KEYBOARD_COMMAND_TYPES.KEY_DOWN,
      payload: { key: 'ctrl' },
    });
    sendEnc(MESSAGE_TYPES.KEY_TEXT, {
      type: KEYBOARD_COMMAND_TYPES.TEXT,
      payload: { text: 'Ok' },
    });
    sendEnc(MESSAGE_TYPES.MEDIA_COMMAND, {
      type: MEDIA_COMMAND_TYPES.TOGGLE,
      payload: {},
    });
    await waitForCondition(() => capturedInputs.length >= 7, 4000, '7+ captured inputs');

    // 6. Disconnecting BLE peer MUST automatically release held CTRL modifier!
    const countBeforeDisconnect = capturedInputs.length;
    mockBleno.emit('disconnect', 'ble:h1', 'h1');
    await waitForCondition(
      () =>
        capturedInputs
          .slice(countBeforeDisconnect)
          .some((inp) => inp.u?.ki?.wVk === 0x11 && (inp.u?.ki?.dwFlags & 0x0002) === 0x0002),
      4000,
      'CTRL modifier release input on BLE disconnect'
    );

    // 7. Admin Control Server enforces CSRF and exposes /api/bluetooth/stop + /api/bluetooth/start
    const adminInfo = await adminServer.start();
    const htmlRes = await fetch(adminInfo.url);
    const html = await htmlRes.text();
    const csrfMatch = html.match(/const CSRF_TOKEN = "([a-f0-9]+)"/);
    const csrfToken = csrfMatch[1];

    const noCsrfRes = await fetch(`${adminInfo.url}/api/bluetooth/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noCsrfRes.status, 403);

    const stopBtRes = await fetch(`${adminInfo.url}/api/bluetooth/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-CSRF': csrfToken },
      body: JSON.stringify({}),
    });
    assert.equal(stopBtRes.status, 200);
    assert.equal(bleServer.getStateSnapshot().running, false);

    const startBtRes = await fetch(`${adminInfo.url}/api/bluetooth/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-CSRF': csrfToken },
      body: JSON.stringify({}),
    });
    assert.equal(startBtRes.status, 200);
    assert.equal(bleServer.getStateSnapshot().running, true);
  } finally {
    await adminServer.stop();
    await bleServer.stop();
    await wsServer.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
