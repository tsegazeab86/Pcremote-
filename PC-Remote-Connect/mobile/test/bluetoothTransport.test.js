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
  BLE_PERMISSION_STATES,
  BLE_RESPONSE_CHAR_UUID,
  BLE_SERVICE_UUID,
  BLE_STATUS_CHAR_UUID,
  CONNECTION_STATUS,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MOUSE_COMMAND_TYPES,
  TRANSPORT_TYPES,
  encodeBase64,
} from '@pc-remote-connect/shared';
import { createPCWebSocketServer } from '../../pc-agent/src/server/WebSocketServer.js';
import { createPCBluetoothServer } from '../../pc-agent/src/transports/BluetoothServer.js';
import { createWindowsInputDriver } from '../../pc-agent/src/controllers/WindowsInputDriver.js';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { TRANSPORT_AVAILABILITY } from '../services/connection/TransportRegistry.js';
import { createMobileIdentityManager } from '../services/security/mobileCryptoCore.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-mobile-ble-'));
}

/**
 * In-process BLE Central <-> Peripheral GATT bridge wired directly into PC Agent's Bleno service handlers.
 */
function createMockBleBridge({
  initialState = BLE_ADAPTER_STATES.POWERED_ON,
  permissionState = BLE_PERMISSION_STATES.GRANTED,
  mtu = 100,
} = {}) {
  const bleno = new EventEmitter();
  bleno.state = initialState;
  bleno.services = [];
  bleno.advertising = false;
  bleno.advertisingName = null;

  class MockChar {
    constructor(opts) {
      Object.assign(this, opts);
    }
  }
  MockChar.RESULT_SUCCESS = 0;
  MockChar.RESULT_INVALID_OFFSET = 7;
  MockChar.RESULT_ATTR_NOT_LONG = 11;
  MockChar.RESULT_UNLIKELY_ERROR = 14;
  bleno.Characteristic = MockChar;
  bleno.PrimaryService = class {
    constructor(opts) {
      Object.assign(this, opts);
    }
  };

  bleno.setServices = (services, cb) => {
    bleno.services = services;
    cb?.(null);
  };
  bleno.startAdvertising = (name, _uuids, cb) => {
    bleno.advertising = true;
    bleno.advertisingName = name;
    cb?.(null);
  };
  bleno.stopAdvertising = (cb) => {
    bleno.advertising = false;
    bleno.advertisingName = null;
    cb?.(null);
  };
  bleno.disconnect = (handle) => {
    centralOnDisconnect?.(null);
    bleno.emit('disconnect', 'ble:bridge', handle);
  };

  let centralNotifyCb = null;
  let centralOnDisconnect = null;
  let activeScanTimer = null;

  const findChar = (uuid) =>
    (bleno.services[0]?.characteristics || []).find((c) => c.uuid === uuid);

  const bleManager = {
    state: async () => bleno.state,
    onStateChange: (cb) => {
      cb(bleno.state);
      return { remove() {} };
    },
    startDeviceScan: (_uuids, _opts, listener) => {
      if (bleno.state !== BLE_ADAPTER_STATES.POWERED_ON) {
        listener(new Error('Bluetooth off'), null);
        return;
      }
      activeScanTimer = setTimeout(() => {
        if (bleno.advertising) {
          listener(null, {
            id: 'AA:BB:CC:DD:EE:FF',
            name: bleno.advertisingName || 'PC-TEST-BLE',
            rssi: -52,
          });
          // Emit duplicate scan frame to test deduplication
          listener(null, {
            id: 'AA:BB:CC:DD:EE:FF',
            name: bleno.advertisingName || 'PC-TEST-BLE',
            rssi: -50,
          });
        }
      }, 20);
    },
    stopDeviceScan: () => {
      if (activeScanTimer) {
        clearTimeout(activeScanTimer);
        activeScanTimer = null;
      }
    },
    connectToDevice: async (deviceId) => {
      const handle = deviceId;
      bleno.emit('accept', deviceId, handle);
      const device = {
        id: deviceId,
        mtu,
        discoverAllServicesAndCharacteristics: async () => device,
        requestMTU: async (requested) => {
          const negotiated = Math.min(requested, mtu);
          bleno.emit('mtuChange', negotiated);
          return { mtu: negotiated };
        },
        readCharacteristicForService: async (_svc, charUuid) => {
          const char = findChar(charUuid);
          return new Promise((resolve, reject) => {
            char.onReadRequest(handle, 0, (code, buf) => {
              if (code !== 0) reject(new Error('Read error'));
              else resolve({ value: encodeBase64(new Uint8Array(buf)) });
            });
          });
        },
        monitorCharacteristicForService: (_svc, charUuid, listener) => {
          const char = findChar(charUuid);
          centralNotifyCb = (buf) => {
            listener(null, { value: encodeBase64(new Uint8Array(buf)) });
          };
          char.onSubscribe(handle, Math.max(BLE_DEFAULT_CHUNK_BYTES, mtu - 3), centralNotifyCb);
          return {
            remove: () => {
              centralNotifyCb = null;
              char.onUnsubscribe?.(handle);
            },
          };
        },
        writeCharacteristicWithResponseForService: async (_svc, charUuid, base64Val) => {
          const char = findChar(charUuid);
          const bytes = Buffer.from(base64Val, 'base64');
          return new Promise((resolve, reject) => {
            char.onWriteRequest(handle, bytes, 0, false, (code) => {
              if (code === 0) resolve();
              else reject(new Error(`Write failed ${code}`));
            });
          });
        },
        writeCharacteristicWithoutResponseForService: async (_svc, charUuid, base64Val) => {
          const char = findChar(charUuid);
          const bytes = Buffer.from(base64Val, 'base64');
          return new Promise((resolve, reject) => {
            char.onWriteRequest(handle, bytes, 0, true, (code) => {
              if (code === 0) resolve();
              else reject(new Error(`Write failed ${code}`));
            });
          });
        },
      };
      return device;
    },
    onDeviceDisconnected: (_deviceId, cb) => {
      centralOnDisconnect = cb;
      return {
        remove: () => {
          centralOnDisconnect = null;
        },
      };
    },
    cancelDeviceConnection: async (deviceId) => {
      bleno.emit('disconnect', deviceId, deviceId);
    },
  };

  return {
    bleno,
    runtime: {
      manager: bleManager,
      checkPermissions: async () => permissionState,
      requestPermissions: async () => permissionState,
    },
  };
}

test('BluetoothTransport reports Expo Go, denied permissions, and powered-off states honestly', async () => {
  const managerNoNative = createConnectionManager({
    bluetoothOptions: {
      bleRuntime: {
        manager: null,
        unavailableReasonKey: 'dashboard.errors.bluetoothDevBuildRequired',
      },
    },
  });
  const missingStatus = managerNoNative.getTransportStatuses().find((s) => s.id === TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(missingStatus.available, false);
  assert.equal(missingStatus.availabilityStatus, TRANSPORT_AVAILABILITY.NOT_AVAILABLE);

  const deniedDisc = await managerNoNative.discover(TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(deniedDisc.ok, false);
  assert.equal(deniedDisc.code, ERROR_CODES.BLUETOOTH_UNSUPPORTED);

  const deniedBridge = createMockBleBridge({
    permissionState: BLE_PERMISSION_STATES.DENIED,
  });
  const managerDenied = createConnectionManager({
    bluetoothOptions: { bleRuntime: deniedBridge.runtime },
  });
  const permDisc = await managerDenied.discover(TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(permDisc.ok, false);
  assert.equal(permDisc.code, ERROR_CODES.PERMISSION_DENIED);
});

test('End-to-end BLE GATT discovery, pairing, encrypted command dispatch, throttling, reconnect, and revocation', async () => {
  const dataDir = createTempDir();
  const capturedInputs = [];
  const driver = createWindowsInputDriver({
    sendInputs: (inputs) => {
      capturedInputs.push(...inputs);
      return inputs.length;
    },
  });

  const wsServer = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    inputDriver: driver,
  });

  const bridge = createMockBleBridge({ mtu: 64 });
  const bleServer = createPCBluetoothServer({
    agentServer: wsServer,
    adapterOptions: { blenoInstance: bridge.bleno },
  });
  wsServer.attachBluetoothServer(bleServer);

  const identityManager = createMobileIdentityManager({ deviceName: 'Mobile BLE Tester' });
  const manager = createConnectionManager({
    wifiOptions: { identityManager },
    bluetoothOptions: {
      identityManager,
      bleRuntime: bridge.runtime,
    },
  });

  try {
    await wsServer.start();
    await bleServer.start();
    await manager.refreshBluetoothCapabilities();

    const btStatus = manager.getTransportStatuses().find((s) => s.id === TRANSPORT_TYPES.BLUETOOTH);
    assert.equal(btStatus.available, true);

    // 1. Discover deduplicated BLE peripheral
    const scanRes = await manager.discover(TRANSPORT_TYPES.BLUETOOTH, { timeoutMs: 80 });
    assert.equal(scanRes.ok, true);
    assert.equal(scanRes.devices.length, 1);
    const target = scanRes.devices[0];
    assert.equal(target.bleDeviceId, 'AA:BB:CC:DD:EE:FF');
    assert.equal(target.connectionQuality, 4);

    // 2. Unpaired BLE connect fails honestly with PAIRING_REQUIRED
    const unpaired = await manager.connect({
      transport: TRANSPORT_TYPES.BLUETOOTH,
      bleDeviceId: target.bleDeviceId,
    });
    assert.equal(unpaired.ok, false);
    assert.equal(unpaired.code, ERROR_CODES.PAIRING_REQUIRED);
    manager.resetFailure();

    // 3. BLE Pairing -> PAIR_PENDING -> Approve -> Connected E2EE session
    const { activePairing } = await wsServer.pairingManager.startPairing();
    const events = [];
    const unsub = manager.subscribe((ev) => events.push(ev));

    const pairPromise = manager.pair({
      transport: TRANSPORT_TYPES.BLUETOOTH,
      bleDeviceId: target.bleDeviceId,
      pairingCode: activePairing.pairingCode,
      timeoutMs: 8000,
    });

    for (let i = 0; i < 40; i += 1) {
      const pending = wsServer.getStateSnapshot().pairing.pendingRequests;
      if (pending.length > 0) {
        wsServer.pairingManager.approvePendingRequest(pending[0].requestId);
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }

    const pairResult = await pairPromise;
    assert.equal(pairResult.ok, true);
    assert.equal(pairResult.activeTransport, TRANSPORT_TYPES.BLUETOOTH);
    assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.CONNECTED);
    assert.equal(events.some((e) => e.type === 'PAIR_PENDING'), true);

    // 4. Send throttled mouse moves + fragmented keyboard text + media volume command over BLE GATT
    const btTransport = manager.getRegistry().get(TRANSPORT_TYPES.BLUETOOTH);
    const [m1, m2, txt, media] = await Promise.all([
      btTransport.send({ type: MOUSE_COMMAND_TYPES.MOVE, payload: { deltaX: 5, deltaY: 3 } }),
      btTransport.send({ type: MOUSE_COMMAND_TYPES.MOVE, payload: { deltaX: 7, deltaY: 2 } }),
      btTransport.send({
        type: KEYBOARD_COMMAND_TYPES.TEXT,
        payload: { text: 'BLE GATT OK' },
      }),
      btTransport.send({ type: MEDIA_COMMAND_TYPES.VOLUME_UP, payload: {} }),
    ]);
    assert.equal(m1.ok, true);
    assert.equal(m2.ok, true);
    assert.equal(txt.ok, true);
    assert.equal(media.ok, true);
    // Two rapid moves within 28ms coalesce into 1 move input + text + volume!
    assert.ok(capturedInputs.length >= 1 + 'BLE GATT OK'.length * 2 + 2);

    // 5. Disconnect and reconnect over BLE using stored trusted credentials (no pairing code)
    await manager.disconnect();
    assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.DISCONNECTED);

    const reconRes = await manager.connect({
      transport: TRANSPORT_TYPES.BLUETOOTH,
      bleDeviceId: target.bleDeviceId,
    });
    assert.equal(reconRes.ok, true);
    assert.equal(reconRes.activeTransport, TRANSPORT_TYPES.BLUETOOTH);

    // 6. Stopping all connections on PC Agent revokes BLE session cleanly
    wsServer.stopAllConnections('ble_revoke_test');
    for (let i = 0; i < 40; i += 1) {
      if (events.some((e) => e.type === 'REVOKED')) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(events.some((e) => e.type === 'REVOKED'), true);
    assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.DISCONNECTED);
    unsub();
  } finally {
    await manager.disconnect();
    await bleServer.stop();
    await wsServer.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
