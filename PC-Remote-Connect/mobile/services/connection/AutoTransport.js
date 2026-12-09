import { CONNECTION_STATUS, ERROR_CODES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { TRANSPORT_AVAILABILITY } from './TransportRegistry.js';

/**
 * Automatic transport coordinator.
 * Evaluates registered transports in priority order (Wi-Fi -> Bluetooth),
 * falls back to Bluetooth when Wi-Fi is unavailable or unreachable,
 * and never invents fake devices or connections.
 * @param {import('./TransportRegistry').TransportRegistry} registry
 */
export function createAutoTransport(registry) {
  const priorityOrder = [TRANSPORT_TYPES.WIFI, TRANSPORT_TYPES.BLUETOOTH];

  function resolveCandidate() {
    for (const id of priorityOrder) {
      const transport = registry.get(id);
      if (transport && transport.isAvailable().available) {
        return transport;
      }
    }
    return null;
  }

  function listAvailableTransports() {
    const ready = [];
    for (const id of priorityOrder) {
      const transport = registry.get(id);
      if (transport && transport.isAvailable().available) {
        ready.push(transport);
      }
    }
    return ready;
  }

  return {
    id: TRANSPORT_TYPES.AUTO,

    isAvailable() {
      const candidate = resolveCandidate();
      if (candidate) {
        return {
          available: true,
          availabilityStatus: TRANSPORT_AVAILABILITY.READY,
          selectedTransport: candidate.id,
          reasonKey:
            candidate.id === TRANSPORT_TYPES.BLUETOOTH
              ? 'dashboard.methods.autoBluetoothFallbackDesc'
              : 'dashboard.methods.autoReadyDesc',
        };
      }
      return {
        available: false,
        availabilityStatus: TRANSPORT_AVAILABILITY.NOT_CONFIGURED,
        selectedTransport: null,
        reasonKey: 'dashboard.methods.autoStatusDesc',
      };
    },

    getStatus() {
      return {
        transport: TRANSPORT_TYPES.AUTO,
        connectionStatus: CONNECTION_STATUS.DISCONNECTED,
        availabilityStatus: this.isAvailable().availabilityStatus,
      };
    },

    async discover(options = {}) {
      const readyTransports = listAvailableTransports();
      if (readyTransports.length === 0) {
        return {
          ok: false,
          devices: [],
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.noTransportReady',
        };
      }

      const settled = await Promise.allSettled(
        readyTransports.map((transport) => transport.discover(options))
      );

      const mergedByKey = new Map();
      let anySuccess = false;
      let lastFailure = null;

      settled.forEach((res) => {
        if (res.status !== 'fulfilled') return;
        const value = res.value;
        if (!value?.ok) {
          lastFailure = value;
          return;
        }
        anySuccess = true;
        for (const dev of value.devices || []) {
          const mergeKey = dev.deviceId || dev.bleDeviceId || `${dev.host}:${dev.port}`;
          const existing = mergedByKey.get(mergeKey);
          if (!existing) {
            mergedByKey.set(mergeKey, dev);
          } else {
            mergedByKey.set(mergeKey, {
              ...existing,
              ...dev,
              host: existing.host || dev.host || null,
              port: existing.port || dev.port || null,
              bleDeviceId: existing.bleDeviceId || dev.bleDeviceId || null,
              trusted: Boolean(existing.trusted || dev.trusted),
              transports: Array.from(
                new Set([
                  ...(existing.transports || [existing.transport].filter(Boolean)),
                  ...(dev.transports || [dev.transport].filter(Boolean)),
                ])
              ),
            });
          }
        }
      });

      if (!anySuccess && lastFailure) {
        return lastFailure;
      }

      return {
        ok: true,
        devices: Array.from(mergedByKey.values()),
      };
    },

    stopDiscovery() {
      for (const id of priorityOrder) {
        const transport = registry.get(id);
        if (transport && typeof transport.stopDiscovery === 'function') {
          transport.stopDiscovery();
        }
      }
    },

    async connect(options = {}) {
      const readyTransports = listAvailableTransports();
      if (readyTransports.length === 0) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.noTransportReady',
        };
      }

      let lastFailure = null;
      let sawPairingRequired = null;

      for (const transport of readyTransports) {
        if (transport.id === TRANSPORT_TYPES.WIFI && options.bleDeviceId && !options.host && !options.pcDeviceId) {
          // Caller specifically passed a BLE device ID with no Wi-Fi host -> try Bluetooth directly
          continue;
        }
        if (transport.id === TRANSPORT_TYPES.BLUETOOTH && options.host && !options.bleDeviceId && !options.pcDeviceId) {
          // Caller specifically passed an explicit LAN IP only
          continue;
        }

        const attempt = await transport.connect(options);
        if (attempt.ok) {
          return {
            ...attempt,
            transport: attempt.transport || transport.id,
          };
        }

        if (attempt.code === ERROR_CODES.PAIRING_REQUIRED) {
          sawPairingRequired = attempt;
        } else {
          lastFailure = attempt;
        }
      }

      return (
        lastFailure ||
        sawPairingRequired || {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.noTransportReady',
        }
      );
    },

    async disconnect() {
      for (const id of priorityOrder) {
        const transport = registry.get(id);
        if (transport) {
          await transport.disconnect();
        }
      }
      return {
        ok: true,
        connectionStatus: CONNECTION_STATUS.DISCONNECTED,
      };
    },
  };
}
