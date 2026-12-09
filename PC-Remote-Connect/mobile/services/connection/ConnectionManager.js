import { CONNECTION_STATUS, ERROR_CODES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { assertValidTransition } from './ConnectionState.js';
import { TransportRegistry } from './TransportRegistry.js';
import { createWiFiTransport } from './WiFiTransport.js';
import { createBluetoothTransport } from './BluetoothTransport.js';
import { createAutoTransport } from './AutoTransport.js';

/**
 * Coordinates transport selection (Wi-Fi, Bluetooth, Automatic), pairing,
 * authenticated lifecycle transitions, safe transport switching without duplicate sessions,
 * duplicate-attempt prevention, and disconnect cleanup.
 */
export function createConnectionManager(options = {}) {
  const registry = options.registry || new TransportRegistry();

  if (!registry.get(TRANSPORT_TYPES.WIFI)) {
    registry.register(createWiFiTransport(options.wifiOptions));
  }
  if (!registry.get(TRANSPORT_TYPES.BLUETOOTH)) {
    registry.register(createBluetoothTransport(options.bluetoothOptions));
  }
  if (!registry.get(TRANSPORT_TYPES.AUTO)) {
    registry.register(createAutoTransport(registry));
  }

  let currentStatus = CONNECTION_STATUS.DISCONNECTED;
  let preferredTransport = TRANSPORT_TYPES.AUTO;
  let activeTransport = null;
  let inFlight = false;

  const eventSubscribers = new Set();

  function emitEvent(event) {
    for (const cb of eventSubscribers) {
      try {
        cb(event);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  function bindAdapterEvents(transportId, adapter) {
    if (!adapter || typeof adapter.subscribe !== 'function') return;
    adapter.subscribe((ev) => {
      if (ev.type === 'BLUETOOTH_CAPABILITIES') {
        emitEvent({ ...ev, connectionStatus: currentStatus, activeTransport });
        return;
      }

      if (
        ev.type === 'PAIR_PENDING' ||
        ev.type === 'METRICS' ||
        ev.type === 'ERROR' ||
        ev.type === 'SCREEN_FRAME_BINARY' ||
        ev.type === 'SCREEN_CONTROL' ||
        ev.type === 'SCREEN_ERROR'
      ) {
        emitEvent({
          ...ev,
          transport: transportId,
          connectionStatus: currentStatus,
          activeTransport,
        });
        return;
      }

      if (ev.type === 'RECONNECTING') {
        if (activeTransport && activeTransport !== transportId) return;
        currentStatus = CONNECTION_STATUS.RECONNECTING;
      } else if (ev.type === 'RECONNECTED') {
        currentStatus = CONNECTION_STATUS.CONNECTED;
        activeTransport = transportId;
      } else if (ev.type === 'RECONNECT_FAILED') {
        if (activeTransport && activeTransport !== transportId) return;
        currentStatus = CONNECTION_STATUS.FAILED;
        activeTransport = null;
      } else if (ev.type === 'REVOKED' || ev.type === 'DISCONNECTED') {
        if (activeTransport && activeTransport !== transportId) return;
        currentStatus = CONNECTION_STATUS.DISCONNECTED;
        activeTransport = null;
      }
      emitEvent({
        ...ev,
        transport: transportId,
        connectionStatus: currentStatus,
        activeTransport,
      });
    });
  }

  bindAdapterEvents(TRANSPORT_TYPES.WIFI, registry.get(TRANSPORT_TYPES.WIFI));
  bindAdapterEvents(TRANSPORT_TYPES.BLUETOOTH, registry.get(TRANSPORT_TYPES.BLUETOOTH));

  function setStatus(nextStatus) {
    currentStatus = assertValidTransition(currentStatus, nextStatus);
    return currentStatus;
  }

  return {
    getRegistry() {
      return registry;
    },

    subscribe(listener) {
      eventSubscribers.add(listener);
      return () => eventSubscribers.delete(listener);
    },

    configureWiFiRuntime(runtimeDeps) {
      const wifi = registry.get(TRANSPORT_TYPES.WIFI);
      if (wifi && typeof wifi.configureRuntime === 'function') {
        wifi.configureRuntime(runtimeDeps);
      }
    },

    configureBluetoothRuntime(runtimeDeps) {
      const bt = registry.get(TRANSPORT_TYPES.BLUETOOTH);
      if (bt && typeof bt.configureRuntime === 'function') {
        bt.configureRuntime(runtimeDeps);
      }
    },

    getBluetoothCapabilities() {
      const bt = registry.get(TRANSPORT_TYPES.BLUETOOTH);
      return bt?.getCapabilities?.() || null;
    },

    async refreshBluetoothCapabilities() {
      const bt = registry.get(TRANSPORT_TYPES.BLUETOOTH);
      if (!bt?.refreshCapabilities) return null;
      return bt.refreshCapabilities();
    },

    async requestBluetoothPermissions() {
      const bt = registry.get(TRANSPORT_TYPES.BLUETOOTH);
      if (!bt?.requestPermissions) {
        return {
          ok: false,
          code: ERROR_CODES.BLUETOOTH_UNSUPPORTED,
          messageKey: 'dashboard.errors.bluetoothDevBuildRequired',
        };
      }
      return bt.requestPermissions();
    },

    getConnectionInfo() {
      return {
        connectionStatus: currentStatus,
        preferredTransport,
        activeTransport,
        inFlight,
      };
    },

    getTransportStatuses() {
      return [TRANSPORT_TYPES.WIFI, TRANSPORT_TYPES.BLUETOOTH, TRANSPORT_TYPES.AUTO].map((id) => {
        const adapter = registry.get(id);
        return {
          id,
          ...adapter.isAvailable(),
        };
      });
    },

    selectPreferredTransport(transportId) {
      if (!registry.get(transportId)) {
        return { ok: false, code: ERROR_CODES.TRANSPORT_UNAVAILABLE };
      }
      preferredTransport = transportId;
      return {
        ok: true,
        preferredTransport,
        availability: registry.get(transportId).isAvailable(),
      };
    },

    stopDiscovery() {
      for (const id of [TRANSPORT_TYPES.BLUETOOTH, TRANSPORT_TYPES.AUTO, TRANSPORT_TYPES.WIFI]) {
        const adapter = registry.get(id);
        if (adapter && typeof adapter.stopDiscovery === 'function') {
          adapter.stopDiscovery();
        }
      }
      if (currentStatus === CONNECTION_STATUS.DISCOVERING) {
        currentStatus = CONNECTION_STATUS.DISCONNECTED;
        inFlight = false;
      }
    },

    async discover(transportId = preferredTransport, discoverOptions = {}) {
      if (inFlight) {
        return {
          ok: false,
          devices: [],
          code: ERROR_CODES.RATE_LIMITED,
          messageKey: 'dashboard.errors.requestInProgress',
        };
      }

      const adapter = registry.get(transportId) || registry.get(TRANSPORT_TYPES.AUTO);
      inFlight = true;
      setStatus(CONNECTION_STATUS.DISCOVERING);

      try {
        const result = await adapter.discover(discoverOptions);
        if (currentStatus === CONNECTION_STATUS.DISCOVERING) {
          setStatus(CONNECTION_STATUS.DISCONNECTED);
        }
        return result;
      } catch {
        currentStatus = CONNECTION_STATUS.FAILED;
        return {
          ok: false,
          devices: [],
          code: ERROR_CODES.UNKNOWN_ERROR,
          messageKey: 'dashboard.errors.discoveryFailed',
        };
      } finally {
        inFlight = false;
      }
    },

    async pair(pairingOptions = {}) {
      if (inFlight) {
        return {
          ok: false,
          code: ERROR_CODES.RATE_LIMITED,
          messageKey: 'dashboard.errors.requestInProgress',
        };
      }

      const targetTransportId =
        pairingOptions.transport ||
        (pairingOptions.bleDeviceId && !pairingOptions.host
          ? TRANSPORT_TYPES.BLUETOOTH
          : TRANSPORT_TYPES.WIFI);

      const adapter = registry.get(targetTransportId);
      if (!adapter || typeof adapter.pair !== 'function') {
        setStatus(CONNECTION_STATUS.FAILED);
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.noTransportReady',
        };
      }

      if (activeTransport && activeTransport !== targetTransportId) {
        const prev = registry.get(activeTransport);
        if (prev) {
          await prev.disconnect();
        }
        activeTransport = null;
        currentStatus = CONNECTION_STATUS.DISCONNECTED;
      }

      inFlight = true;
      setStatus(CONNECTION_STATUS.PAIRING);

      try {
        const result = await adapter.pair(pairingOptions);
        if (result.ok) {
          setStatus(CONNECTION_STATUS.AUTHENTICATING);
          setStatus(CONNECTION_STATUS.CONNECTED);
          activeTransport = result.transport || targetTransportId;
          return {
            ok: true,
            connectionStatus: currentStatus,
            activeTransport,
            pcInfo: result.pcInfo || null,
            pcIdentity: result.pcIdentity || null,
          };
        }

        setStatus(CONNECTION_STATUS.FAILED);
        activeTransport = null;
        return result;
      } catch {
        setStatus(CONNECTION_STATUS.FAILED);
        activeTransport = null;
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          messageKey: 'dashboard.errors.connectionFailed',
        };
      } finally {
        inFlight = false;
      }
    },

    async connect(connectOptions = {}) {
      if (inFlight) {
        return {
          ok: false,
          code: ERROR_CODES.RATE_LIMITED,
          messageKey: 'dashboard.errors.requestInProgress',
        };
      }

      const targetId = connectOptions.transport || preferredTransport;

      if (currentStatus === CONNECTION_STATUS.CONNECTED) {
        if (
          targetId !== TRANSPORT_TYPES.AUTO &&
          activeTransport &&
          targetId !== activeTransport
        ) {
          return switchTransport(targetId, connectOptions);
        }
        return {
          ok: true,
          connectionStatus: currentStatus,
          activeTransport,
        };
      }

      const adapter = registry.get(targetId);
      if (!adapter) {
        setStatus(CONNECTION_STATUS.FAILED);
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.noTransportReady',
        };
      }

      inFlight = true;
      setStatus(CONNECTION_STATUS.CONNECTING);

      try {
        const result = await adapter.connect(connectOptions);
        if (result.ok) {
          setStatus(CONNECTION_STATUS.AUTHENTICATING);
          setStatus(CONNECTION_STATUS.CONNECTED);
          activeTransport = result.transport || (targetId === TRANSPORT_TYPES.AUTO ? null : targetId);
          return {
            ok: true,
            connectionStatus: currentStatus,
            activeTransport,
            pcInfo: result.pcInfo || null,
            pcIdentity: result.pcIdentity || null,
          };
        }

        setStatus(CONNECTION_STATUS.FAILED);
        activeTransport = null;
        return result;
      } catch {
        setStatus(CONNECTION_STATUS.FAILED);
        activeTransport = null;
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          messageKey: 'dashboard.errors.connectionFailed',
        };
      } finally {
        inFlight = false;
      }
    },

    async disconnect() {
      const adapter = activeTransport ? registry.get(activeTransport) : registry.get(preferredTransport);
      if (adapter) {
        await adapter.disconnect();
      }
      activeTransport = null;
      currentStatus = CONNECTION_STATUS.DISCONNECTED;
      inFlight = false;
      return {
        ok: true,
        connectionStatus: currentStatus,
      };
    },

    resetFailure() {
      if (currentStatus === CONNECTION_STATUS.FAILED) {
        setStatus(CONNECTION_STATUS.DISCONNECTED);
      }
      return currentStatus;
    },

    async sendScreenControl(command) {
      if (currentStatus !== CONNECTION_STATUS.CONNECTED || !activeTransport) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'screen.errors.connectionRequired',
        };
      }
      if (activeTransport !== TRANSPORT_TYPES.WIFI) {
        return {
          ok: false,
          code: ERROR_CODES.SCREEN_WIFI_REQUIRED,
          messageKey: 'screen.errors.wifiRequired',
        };
      }
      const wifi = registry.get(TRANSPORT_TYPES.WIFI);
      if (!wifi || typeof wifi.sendScreenControl !== 'function') {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'screen.errors.wifiRequired',
        };
      }
      return wifi.sendScreenControl(command);
    },

    async sendCommand(command) {
      if (currentStatus !== CONNECTION_STATUS.CONNECTED || !activeTransport) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Connected session required.',
        };
      }
      const adapter = registry.get(activeTransport);
      if (!adapter || typeof adapter.send !== 'function') {
        return {
          ok: false,
          code: ERROR_CODES.NOT_IMPLEMENTED,
          message: 'Active transport does not support commands.',
        };
      }
      return adapter.send(command);
    },

    async sendFileCommand(command) {
      if (currentStatus !== CONNECTION_STATUS.CONNECTED || !activeTransport) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'files.errors.connectionRequired',
          message: 'Connected Wi-Fi session required for file transfer.',
        };
      }
      if (activeTransport !== TRANSPORT_TYPES.WIFI) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'files.errors.wifiRequired',
          message: 'File transfers require a local Wi-Fi connection.',
        };
      }
      const wifi = registry.get(TRANSPORT_TYPES.WIFI);
      if (!wifi || typeof wifi.sendFileCommand !== 'function') {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'files.errors.wifiRequired',
          message: 'Wi-Fi file transfer adapter unavailable.',
        };
      }
      return wifi.sendFileCommand(command);
    },

    async requestMonitorMetrics() {
      if (currentStatus !== CONNECTION_STATUS.CONNECTED || !activeTransport) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Connected session required.',
        };
      }
      const adapter = registry.get(activeTransport);
      if (!adapter || typeof adapter.requestMonitorMetrics !== 'function') {
        return { ok: false, code: ERROR_CODES.NOT_IMPLEMENTED };
      }
      return adapter.requestMonitorMetrics();
    },

    switchTransport,
  };

  async function switchTransport(targetTransport, connectOptions = {}) {
    if (inFlight) {
      return {
        ok: false,
        code: ERROR_CODES.RATE_LIMITED,
        messageKey: 'dashboard.errors.requestInProgress',
      };
    }

    const nextAdapter = registry.get(targetTransport);
    if (!nextAdapter) {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.noTransportReady',
      };
    }

    if (currentStatus === CONNECTION_STATUS.CONNECTED && activeTransport === targetTransport) {
      return {
        ok: true,
        connectionStatus: currentStatus,
        activeTransport,
        alreadyActive: true,
      };
    }

    const previousTransport = activeTransport;
    if (previousTransport) {
      const prevAdapter = registry.get(previousTransport);
      if (prevAdapter) {
        await prevAdapter.disconnect();
      }
      activeTransport = null;
      currentStatus = CONNECTION_STATUS.DISCONNECTED;
    }

    preferredTransport = targetTransport;
    inFlight = true;
    setStatus(CONNECTION_STATUS.CONNECTING);

    try {
      const result = await nextAdapter.connect({
        ...connectOptions,
        transport: targetTransport,
      });

      if (result.ok) {
        setStatus(CONNECTION_STATUS.AUTHENTICATING);
        setStatus(CONNECTION_STATUS.CONNECTED);
        activeTransport = result.transport || (targetTransport === TRANSPORT_TYPES.AUTO ? null : targetTransport);
        return {
          ok: true,
          switchedFrom: previousTransport,
          connectionStatus: currentStatus,
          activeTransport,
          pcInfo: result.pcInfo || null,
          pcIdentity: result.pcIdentity || null,
        };
      }

      setStatus(CONNECTION_STATUS.FAILED);
      activeTransport = null;
      return result;
    } catch {
      setStatus(CONNECTION_STATUS.FAILED);
      activeTransport = null;
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        messageKey: 'dashboard.errors.connectionFailed',
      };
    } finally {
      inFlight = false;
    }
  }
}

export const defaultConnectionManager = createConnectionManager();
