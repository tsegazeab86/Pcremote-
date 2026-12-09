import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTION_STATUS,
  ERROR_CODES,
  TRANSPORT_TYPES,
} from '@pc-remote-connect/shared';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { TransportRegistry, TRANSPORT_AVAILABILITY } from '../services/connection/TransportRegistry.js';
import { createAutoTransport } from '../services/connection/AutoTransport.js';

function createFakeAdapter(id, config = {}) {
  let available = config.available ?? true;
  let connected = false;
  let disconnectCalls = 0;
  let connectDelayMs = config.connectDelayMs ?? 15;
  const listeners = new Set();

  return {
    id,
    get stats() {
      return { connected, disconnectCalls };
    },
    setAvailable(next) {
      available = next;
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    isAvailable() {
      return {
        available,
        availabilityStatus: connected
          ? TRANSPORT_AVAILABILITY.CONNECTED
          : available
          ? TRANSPORT_AVAILABILITY.READY
          : TRANSPORT_AVAILABILITY.NOT_AVAILABLE,
        reasonKey: `${id}.reason`,
      };
    },
    getStatus() {
      return {
        transport: id,
        connectionStatus: connected ? CONNECTION_STATUS.CONNECTED : CONNECTION_STATUS.DISCONNECTED,
        availabilityStatus: this.isAvailable().availabilityStatus,
      };
    },
    async discover() {
      if (!available) {
        return {
          ok: false,
          devices: [],
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.noTransportReady',
        };
      }
      return {
        ok: true,
        devices: config.devices || [],
      };
    },
    stopDiscovery() {},
    async pair() {
      return { ok: true, transport: id };
    },
    async connect() {
      await new Promise((r) => setTimeout(r, connectDelayMs));
      if (!available || config.failConnect) {
        return {
          ok: false,
          code: config.failCode || ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.connectionFailed',
        };
      }
      connected = true;
      return {
        ok: true,
        transport: id,
        pcIdentity: { pcDeviceId: 'pc-1', pcName: 'WORKSTATION' },
        pcInfo: {
          deviceId: 'pc-1',
          deviceName: 'WORKSTATION',
          operatingSystem: 'Windows 11',
          connectionStatus: CONNECTION_STATUS.CONNECTED,
        },
      };
    },
    async disconnect() {
      disconnectCalls += 1;
      connected = false;
      for (const cb of listeners) {
        cb({ type: 'DISCONNECTED' });
      }
      return { ok: true, connectionStatus: CONNECTION_STATUS.DISCONNECTED };
    },
  };
}

test('AutoTransport prioritizes Wi-Fi when ready and falls back automatically to Bluetooth when Wi-Fi is unreachable', async () => {
  const registry = new TransportRegistry();
  const wifi = createFakeAdapter(TRANSPORT_TYPES.WIFI, {
    available: true,
    devices: [{ deviceId: 'pc-1', deviceName: 'OFFICE-PC', host: '192.168.1.50', port: 48720, transport: 'WIFI' }],
  });
  const bluetooth = createFakeAdapter(TRANSPORT_TYPES.BLUETOOTH, {
    available: true,
    devices: [{ deviceId: 'pc-1', bleDeviceId: 'AA:BB', deviceName: 'OFFICE-PC', transport: 'BLUETOOTH' }],
  });
  registry.register(wifi).register(bluetooth).register(createAutoTransport(registry));

  const manager = createConnectionManager({ registry });

  // 1. Both ready -> AUTO picks WIFI
  const autoAvail = manager.getRegistry().get(TRANSPORT_TYPES.AUTO).isAvailable();
  assert.equal(autoAvail.selectedTransport, TRANSPORT_TYPES.WIFI);

  // Unified discovery merges matching pc-1 capabilities from both transports cleanly
  const discRes = await manager.discover(TRANSPORT_TYPES.AUTO);
  assert.equal(discRes.ok, true);
  assert.equal(discRes.devices.length, 1);
  assert.equal(discRes.devices[0].host, '192.168.1.50');
  assert.equal(discRes.devices[0].bleDeviceId, 'AA:BB');

  const wifiFirst = await manager.connect({ transport: TRANSPORT_TYPES.AUTO });
  assert.equal(wifiFirst.ok, true);
  assert.equal(wifiFirst.activeTransport, TRANSPORT_TYPES.WIFI);
  await manager.disconnect();

  // 2. Wi-Fi becomes unreachable -> AUTO falls back to BLUETOOTH automatically
  wifi.setAvailable(false);
  const autoFallbackAvail = manager.getRegistry().get(TRANSPORT_TYPES.AUTO).isAvailable();
  assert.equal(autoFallbackAvail.selectedTransport, TRANSPORT_TYPES.BLUETOOTH);

  const btFallback = await manager.connect({ transport: TRANSPORT_TYPES.AUTO });
  assert.equal(btFallback.ok, true);
  assert.equal(btFallback.activeTransport, TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(wifi.stats.connected, false);
  assert.equal(bluetooth.stats.connected, true);
});

test('ConnectionManager switchTransport cleanly closes previous session without duplicate active sessions or race conditions', async () => {
  const registry = new TransportRegistry();
  const wifi = createFakeAdapter(TRANSPORT_TYPES.WIFI, { available: true, connectDelayMs: 30 });
  const bluetooth = createFakeAdapter(TRANSPORT_TYPES.BLUETOOTH, { available: true, connectDelayMs: 30 });
  registry.register(wifi).register(bluetooth).register(createAutoTransport(registry));

  const manager = createConnectionManager({ registry });

  // Duplicate simultaneous connect attempts are rejected cleanly
  const firstPromise = manager.connect({ transport: TRANSPORT_TYPES.WIFI });
  const duplicateRes = await manager.connect({ transport: TRANSPORT_TYPES.WIFI });
  assert.equal(duplicateRes.ok, false);
  assert.equal(duplicateRes.code, ERROR_CODES.RATE_LIMITED);
  const firstRes = await firstPromise;
  assert.equal(firstRes.ok, true);
  assert.equal(wifi.stats.connected, true);
  assert.equal(bluetooth.stats.connected, false);

  // Switch cleanly Wi-Fi -> Bluetooth
  const switchToBt = await manager.switchTransport(TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(switchToBt.ok, true);
  assert.equal(switchToBt.switchedFrom, TRANSPORT_TYPES.WIFI);
  assert.equal(switchToBt.activeTransport, TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(wifi.stats.connected, false);
  assert.equal(wifi.stats.disconnectCalls, 1);
  assert.equal(bluetooth.stats.connected, true);

  // Switch cleanly Bluetooth -> Wi-Fi
  const switchToWifi = await manager.switchTransport(TRANSPORT_TYPES.WIFI);
  assert.equal(switchToWifi.ok, true);
  assert.equal(switchToWifi.switchedFrom, TRANSPORT_TYPES.BLUETOOTH);
  assert.equal(switchToWifi.activeTransport, TRANSPORT_TYPES.WIFI);
  assert.equal(bluetooth.stats.connected, false);
  assert.equal(bluetooth.stats.disconnectCalls, 1);
  assert.equal(wifi.stats.connected, true);

  await manager.disconnect();
  assert.equal(wifi.stats.connected, false);
  assert.equal(bluetooth.stats.connected, false);
});
