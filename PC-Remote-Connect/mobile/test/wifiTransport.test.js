import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CONNECTION_STATUS,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MOUSE_COMMAND_TYPES,
  TRANSPORT_TYPES,
} from '@pc-remote-connect/shared';
import { createPCWebSocketServer } from '../../pc-agent/src/server/WebSocketServer.js';
import { createWindowsInputDriver } from '../../pc-agent/src/controllers/WindowsInputDriver.js';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { createMobileIdentityManager } from '../services/security/mobileCryptoCore.js';
import { isAllowedLocalHost, isPrivateLanIPv4 } from '../services/connection/WiFiDiscovery.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-mobile-wifi-'));
}

test('WiFiDiscovery restricts targets to private LAN IPv4 and loopback hosts', () => {
  assert.equal(isPrivateLanIPv4('192.168.1.45'), true);
  assert.equal(isPrivateLanIPv4('10.0.0.12'), true);
  assert.equal(isPrivateLanIPv4('172.16.5.9'), true);
  assert.equal(isPrivateLanIPv4('8.8.8.8'), false);
  assert.equal(isAllowedLocalHost('127.0.0.1'), true);
  assert.equal(isAllowedLocalHost('93.184.216.34'), false);
});

test('Mobile ConnectionManager + WiFiTransport pairs, sends encrypted commands, reconnects, and handles revocation against live PC Agent', async () => {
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

  const identityManager = createMobileIdentityManager({ deviceName: 'Mobile Integration Test' });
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

    // 1. Real HTTP LAN discovery probes localhost beacon
    const discovery = await manager.discover(TRANSPORT_TYPES.WIFI, { port });
    assert.equal(discovery.ok, true);
    assert.equal(discovery.devices.length, 1);
    assert.equal(discovery.devices[0].deviceId, pcServer.getStateSnapshot().pcDeviceId);
    assert.equal(discovery.devices[0].pairingActive, true);

    // 2. Connecting before pairing fails cleanly with PAIRING_REQUIRED
    const unpairedAttempt = await manager.connect({
      transport: TRANSPORT_TYPES.WIFI,
      host: '127.0.0.1',
      port,
    });
    assert.equal(unpairedAttempt.ok, false);
    assert.equal(unpairedAttempt.code, ERROR_CODES.PAIRING_REQUIRED);
    manager.resetFailure();

    // 3. Pair mobile client and approve on PC side when PAIR_PENDING arrives
    const wifiTransport = manager.getRegistry().get(TRANSPORT_TYPES.WIFI);
    const events = [];
    const unsubscribe = manager.subscribe((ev) => events.push(ev));

    const pairPromise = manager.pair({
      host: '127.0.0.1',
      port,
      tls: false,
      pairingId: activePairing.pairingId,
      pairingCode: activePairing.pairingCode,
      pcDeviceId: activePairing.qrPayload.pcDeviceId,
      pcPublicKey: activePairing.qrPayload.pcPublicKey,
      timeoutMs: 8000,
    });

    // Wait briefly until PC Agent receives pending pairing request, then approve
    for (let i = 0; i < 40; i += 1) {
      const pending = pcServer.getStateSnapshot().pairing.pendingRequests;
      if (pending.length > 0) {
        pcServer.pairingManager.approvePendingRequest(pending[0].requestId);
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }

    const pairResult = await pairPromise;
    assert.equal(pairResult.ok, true);
    assert.equal(pairResult.connectionStatus, CONNECTION_STATUS.CONNECTED);
    assert.ok(pairResult.pcInfo?.deviceId);
    assert.equal(events.some((e) => e.type === 'PAIR_PENDING'), true);

    // 4. Transmit encrypted mouse, keyboard, and media commands end-to-end
    const moveAck = await wifiTransport.send({
      type: MOUSE_COMMAND_TYPES.MOVE,
      payload: { deltaX: 10, deltaY: -4 },
    });
    assert.equal(moveAck.ok, true);

    const textAck = await wifiTransport.send({
      type: KEYBOARD_COMMAND_TYPES.TEXT,
      payload: { text: 'HiPC' },
    });
    assert.equal(textAck.ok, true);

    const mediaAck = await wifiTransport.send({
      type: MEDIA_COMMAND_TYPES.VOLUME_UP,
      payload: {},
    });
    assert.equal(mediaAck.ok, true);

    assert.ok(capturedInputs.length >= 1 + 'HiPC'.length * 2 + 2);

    // 5. Disconnect and verify honest reconnection via stored trusted PC keys (no pairing code)
    await manager.disconnect();
    assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.DISCONNECTED);

    const reconnectRes = await manager.connect({
      transport: TRANSPORT_TYPES.WIFI,
      host: '127.0.0.1',
      port,
    });
    assert.equal(reconnectRes.ok, true);
    assert.equal(reconnectRes.connectionStatus, CONNECTION_STATUS.CONNECTED);

    // 6. PC Agent stops all connections -> mobile emits REVOKED & transitions cleanly
    pcServer.stopAllConnections('owner_stop_test');
    for (let i = 0; i < 40; i += 1) {
      if (events.some((e) => e.type === 'REVOKED')) break;
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(events.some((e) => e.type === 'REVOKED'), true);
    assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.DISCONNECTED);
    unsubscribe();
  } finally {
    await manager.disconnect();
    await pcServer.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
