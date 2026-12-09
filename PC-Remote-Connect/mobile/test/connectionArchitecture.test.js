import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTION_STATUS, ERROR_CODES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { canTransition, assertValidTransition } from '../services/connection/ConnectionState.js';
import { TransportRegistry, TRANSPORT_AVAILABILITY } from '../services/connection/TransportRegistry.js';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { useConnectionStore } from '../store/connectionStore.js';
import { ManualIPSchema, parseAuthenticatedPCInfo } from '../features/dashboard/models/pcInfoModel.js';

test('ConnectionState validates allowed and disallowed transitions', () => {
  assert.equal(canTransition(CONNECTION_STATUS.DISCONNECTED, CONNECTION_STATUS.CONNECTING), true);
  assert.equal(canTransition(CONNECTION_STATUS.DISCONNECTED, CONNECTION_STATUS.CONNECTED), false);
  assert.throws(() => assertValidTransition(CONNECTION_STATUS.DISCONNECTED, CONNECTION_STATUS.CONNECTED));
});

test('TransportRegistry rejects incomplete transport contracts', () => {
  const registry = new TransportRegistry();
  assert.throws(() => registry.register({ id: 'BROKEN' }));
});

test('ConnectionManager reports Stage 7 Wi-Fi READY, Bluetooth NOT_AVAILABLE, and rejects unpaired connect honestly', async () => {
  const manager = createConnectionManager();
  const statuses = manager.getTransportStatuses();
  const wifi = statuses.find((s) => s.id === TRANSPORT_TYPES.WIFI);
  const bt = statuses.find((s) => s.id === TRANSPORT_TYPES.BLUETOOTH);

  assert.equal(wifi.available, true);
  assert.equal(wifi.availabilityStatus, TRANSPORT_AVAILABILITY.READY);
  assert.equal(bt.available, false);
  assert.equal(bt.availabilityStatus, TRANSPORT_AVAILABILITY.NOT_AVAILABLE);

  const connectResult = await manager.connect({ transport: TRANSPORT_TYPES.WIFI });
  assert.equal(connectResult.ok, false);
  assert.equal(connectResult.code, ERROR_CODES.PAIRING_REQUIRED);
  assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.FAILED);

  await manager.disconnect();
  assert.equal(manager.getConnectionInfo().connectionStatus, CONNECTION_STATUS.DISCONNECTED);
});

test('connectionStore starts disconnected with no fake PC or trust', async () => {
  await useConnectionStore.getState().disconnect();
  const state = useConnectionStore.getState();

  assert.equal(state.connectionStatus, CONNECTION_STATUS.DISCONNECTED);
  assert.equal(state.pcInfo, null);
  assert.equal(state.securityStatus.trusted, false);
  assert.equal(state.securityStatus.activeSession, false);
  assert.deepEqual(state.recentConnections, []);

  state.setPreferredTransport(TRANSPORT_TYPES.WIFI);
  assert.equal(useConnectionStore.getState().preferredTransport, TRANSPORT_TYPES.WIFI);

  const attempt = await useConnectionStore.getState().requestConnect();
  assert.equal(attempt.ok, false);
  assert.equal(useConnectionStore.getState().connectionStatus, CONNECTION_STATUS.FAILED);
  assert.equal(useConnectionStore.getState().pcInfo, null);

  useConnectionStore.getState().clearError();
  assert.equal(useConnectionStore.getState().connectionStatus, CONNECTION_STATUS.DISCONNECTED);
});

test('ManualIPSchema and parseAuthenticatedPCInfo validate inputs safely', () => {
  assert.equal(ManualIPSchema.safeParse({ host: '192.168.1.50', port: '48720' }).success, true);
  assert.equal(ManualIPSchema.safeParse({ host: '999.1.1.1', port: '48720' }).success, false);
  assert.equal(ManualIPSchema.safeParse({ host: '192.168.1.50', port: '80' }).success, false);

  assert.equal(parseAuthenticatedPCInfo({ invalid: true }), null);
  const parsed = parseAuthenticatedPCInfo({
    deviceId: 'win-1',
    deviceName: 'WORKSTATION',
    operatingSystem: 'Windows 11',
    connectionStatus: CONNECTION_STATUS.CONNECTED,
  });
  assert.equal(parsed.deviceName, 'WORKSTATION');
});
