import { create } from 'zustand';
import {
  CONNECTION_STATUS,
  TRANSPORT_TYPES,
  validatePCInfo,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../services/connection/ConnectionManager.js';
import { diagnosticService } from '../services/diagnostics/DiagnosticService.js';

const INITIAL_SECURITY_STATUS = {
  trusted: false,
  activeSession: false,
  paired: false,
  pairingRequired: true,
};

function mapTrustedListToRecent(trustedPCs) {
  if (!Array.isArray(trustedPCs)) return [];
  return trustedPCs.map((pc) => ({
    deviceId: pc.pcDeviceId,
    deviceName: pc.pcName,
    host: pc.host || null,
    port: pc.port || null,
    tls: Boolean(pc.tls),
    bleDeviceId: pc.bleDeviceId || null,
    preferredTransport:
      pc.lastTransport === TRANSPORT_TYPES.BLUETOOTH && !pc.host
        ? TRANSPORT_TYPES.BLUETOOTH
        : pc.lastTransport || TRANSPORT_TYPES.WIFI,
    connectionStatus: CONNECTION_STATUS.DISCONNECTED,
    lastConnectedAt: pc.lastConnectedAt || pc.pairedAt || new Date().toISOString(),
  }));
}

/**
 * Connection state store for the Home Dashboard and all remote controllers.
 * Sensitive credentials or session keys are NEVER stored here.
 */
export const useConnectionStore = create((set, get) => {
  defaultConnectionManager.subscribe((ev) => {
    if (ev.type === 'BLUETOOTH_CAPABILITIES') {
      set({
        bluetoothCapabilities: ev.capabilities || null,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
      });
      return;
    }

    if (ev.type === 'PAIR_PENDING') {
      set({
        pairingState: 'pending_approval',
        pendingPairingInfo: {
          pcName: ev.pcName || null,
          pcDeviceId: ev.pcDeviceId || null,
        },
      });
      return;
    }

    if (ev.type === 'METRICS' && ev.pcInfo) {
      const parsed = validatePCInfo(ev.pcInfo);
      if (parsed.success) {
        set({
          pcInfo: parsed.data,
          connectionQuality: parsed.data.connectionQuality ?? get().connectionQuality,
          lastMetricsUpdatedAt: new Date().toISOString(),
        });
      }
      return;
    }

    if (ev.type === 'RECONNECTING') {
      set({
        connectionStatus: CONNECTION_STATUS.RECONNECTING,
        securityStatus: {
          ...get().securityStatus,
          activeSession: false,
        },
      });
      return;
    }

    if (ev.type === 'RECONNECTED') {
      const parsed = ev.pcInfo ? validatePCInfo(ev.pcInfo) : null;
      set({
        connectionStatus: CONNECTION_STATUS.CONNECTED,
        activeTransport: ev.activeTransport || ev.transport || TRANSPORT_TYPES.WIFI,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        pcInfo: parsed?.success ? parsed.data : get().pcInfo,
        securityStatus: {
          trusted: true,
          activeSession: true,
          paired: true,
          pairingRequired: false,
        },
        lastError: null,
      });
      return;
    }

    if (ev.type === 'REVOKED' || ev.type === 'RECONNECT_FAILED' || ev.type === 'DISCONNECTED') {
      if (ev.type === 'REVOKED' || ev.type === 'RECONNECT_FAILED') {
        diagnosticService.recordEvent({
          category: 'connection',
          code: ev.code || ev.type,
          summary: `Session state event: ${ev.type}`,
        });
      }
      set({
        connectionStatus:
          ev.type === 'RECONNECT_FAILED'
            ? CONNECTION_STATUS.FAILED
            : CONNECTION_STATUS.DISCONNECTED,
        activeTransport: null,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        pcInfo: null,
        connectionQuality: null,
        connectedAt: null,
        securityStatus:
          ev.type === 'REVOKED'
            ? INITIAL_SECURITY_STATUS
            : {
                ...get().securityStatus,
                activeSession: false,
              },
        lastError: ev.messageKey
          ? { code: ev.code, messageKey: ev.messageKey }
          : null,
      });
    }
  });

  return {
    connectionStatus: CONNECTION_STATUS.DISCONNECTED,
    preferredTransport: TRANSPORT_TYPES.AUTO,
    activeTransport: null,
    pcInfo: null,
    connectionQuality: null,
    connectedAt: null,
    lastConnectedAt: null,
    lastMetricsUpdatedAt: null,
    recentConnections: [],
    discoveredDevices: [],
    transportStatuses: defaultConnectionManager.getTransportStatuses(),
    bluetoothCapabilities: defaultConnectionManager.getBluetoothCapabilities(),
    securityStatus: INITIAL_SECURITY_STATUS,
    isRequestingConnection: false,
    isDiscovering: false,
    pairingState: 'idle',
    pendingPairingInfo: null,
    lastCompatibility: null,
    lastError: null,

    refreshTransportStatuses: async () => {
      await defaultConnectionManager.refreshBluetoothCapabilities();
      set({
        bluetoothCapabilities: defaultConnectionManager.getBluetoothCapabilities(),
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
      });
    },

    requestBluetoothPermissions: async () => {
      const res = await defaultConnectionManager.requestBluetoothPermissions();
      set({
        bluetoothCapabilities: defaultConnectionManager.getBluetoothCapabilities(),
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        lastError: res.ok
          ? null
          : {
              code: res.code,
              messageKey: res.messageKey,
            },
      });
      return res;
    },

    loadTrustedPCs: async () => {
      const wifi = defaultConnectionManager.getRegistry().get(TRANSPORT_TYPES.WIFI);
      const idMgr = wifi?.getIdentityManager?.();
      if (!idMgr) return [];
      const list = await idMgr.listTrustedPCs();
      set({
        recentConnections: mapTrustedListToRecent(list),
      });
      return list;
    },

    removeTrustedPC: async (pcDeviceId) => {
      const wifi = defaultConnectionManager.getRegistry().get(TRANSPORT_TYPES.WIFI);
      const idMgr = wifi?.getIdentityManager?.();
      if (!idMgr) return;
      const updated = await idMgr.removeTrustedPC(pcDeviceId);
      set({
        recentConnections: mapTrustedListToRecent(updated),
      });
    },

    setPreferredTransport: (transportId) => {
      const res = defaultConnectionManager.selectPreferredTransport(transportId);
      if (res.ok) {
        set({
          preferredTransport: transportId,
          transportStatuses: defaultConnectionManager.getTransportStatuses(),
          lastError: null,
        });
      }
      return res;
    },

    requestDiscovery: async (options = {}) => {
      if (get().isDiscovering) {
        return { ok: false, devices: [] };
      }

      const targetTransport = options.transport || get().preferredTransport;

      set({
        isDiscovering: true,
        connectionStatus: CONNECTION_STATUS.DISCOVERING,
        discoveredDevices: [],
        lastError: null,
      });

      const result = await defaultConnectionManager.discover(targetTransport, {
        ...options,
        onDeviceFound: (device) => {
          const current = get().discoveredDevices;
          const idx = current.findIndex(
            (item) =>
              (device.bleDeviceId && item.bleDeviceId === device.bleDeviceId) ||
              (device.deviceId && item.deviceId === device.deviceId)
          );
          if (idx >= 0) {
            const copy = [...current];
            copy[idx] = { ...copy[idx], ...device };
            set({ discoveredDevices: copy });
          } else {
            set({ discoveredDevices: [...current, device] });
          }
        },
      });

      set({
        isDiscovering: false,
        discoveredDevices: Array.isArray(result.devices) ? result.devices : [],
        connectionStatus: defaultConnectionManager.getConnectionInfo().connectionStatus,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        bluetoothCapabilities: defaultConnectionManager.getBluetoothCapabilities(),
        lastError: result.ok
          ? null
          : {
              code: result.code,
              messageKey: result.messageKey,
            },
      });

      return result;
    },

    cancelDiscovery: () => {
      defaultConnectionManager.stopDiscovery();
      set({
        isDiscovering: false,
        connectionStatus: defaultConnectionManager.getConnectionInfo().connectionStatus,
      });
    },

    requestPair: async (pairingOptions = {}) => {
      if (get().isRequestingConnection) {
        return { ok: false };
      }

      set({
        isRequestingConnection: true,
        connectionStatus: CONNECTION_STATUS.PAIRING,
        pairingState: 'requesting',
        pendingPairingInfo: {
          pcName: pairingOptions.pcName || null,
          pcDeviceId: pairingOptions.pcDeviceId || null,
        },
        lastError: null,
      });

      const result = await defaultConnectionManager.pair(pairingOptions);
      await get().loadTrustedPCs();

      if (result.ok) {
        const parsed = result.pcInfo ? validatePCInfo(result.pcInfo) : null;
        const now = new Date().toISOString();
        set({
          isRequestingConnection: false,
          connectionStatus: CONNECTION_STATUS.CONNECTED,
          activeTransport: result.activeTransport || TRANSPORT_TYPES.WIFI,
          transportStatuses: defaultConnectionManager.getTransportStatuses(),
          pcInfo: parsed?.success ? parsed.data : null,
          connectionQuality: parsed?.success ? parsed.data.connectionQuality ?? 4 : 4,
          connectedAt: now,
          lastConnectedAt: now,
          lastMetricsUpdatedAt: parsed?.success ? now : null,
          pairingState: 'approved',
          pendingPairingInfo: null,
          securityStatus: {
            trusted: true,
            activeSession: true,
            paired: true,
            pairingRequired: false,
          },
          lastError: null,
        });
        return result;
      }

      diagnosticService.recordEvent({
        category: 'pairing',
        code: result.code || 'PAIR_FAILED',
        summary: 'Pairing attempt did not complete.',
      });

      set({
        isRequestingConnection: false,
        connectionStatus: CONNECTION_STATUS.FAILED,
        activeTransport: null,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        pcInfo: null,
        connectionQuality: null,
        pairingState: 'rejected',
        pendingPairingInfo: null,
        lastError: {
          code: result.code,
          messageKey: result.messageKey,
        },
      });
      return result;
    },

    requestConnect: async (options = {}) => {
      if (get().isRequestingConnection) {
        return { ok: false };
      }

      set({
        isRequestingConnection: true,
        connectionStatus: CONNECTION_STATUS.CONNECTING,
        lastError: null,
      });

      const result = await defaultConnectionManager.connect({
        ...options,
        transport: options.transport || get().preferredTransport,
      });

      await get().loadTrustedPCs();

      if (result.ok) {
        const parsed = result.pcInfo ? validatePCInfo(result.pcInfo) : null;
        const now = new Date().toISOString();
        set({
          isRequestingConnection: false,
          connectionStatus: CONNECTION_STATUS.CONNECTED,
          activeTransport: result.activeTransport,
          transportStatuses: defaultConnectionManager.getTransportStatuses(),
          pcInfo: parsed?.success ? parsed.data : null,
          connectionQuality: parsed?.success ? parsed.data.connectionQuality ?? 4 : 4,
          connectedAt: now,
          lastConnectedAt: now,
          lastMetricsUpdatedAt: parsed?.success ? now : null,
          securityStatus: {
            trusted: true,
            activeSession: true,
            paired: true,
            pairingRequired: false,
          },
          lastError: null,
        });
        return result;
      }

      if (!result.ok) {
        diagnosticService.recordEvent({
          category: 'connection',
          code: result.code || 'CONNECT_FAILED',
          summary: 'Connection handshake failed.',
          meta:
            result.remoteProtocolVersion || result.localProtocolVersion
              ? {
                  remoteProtocolVersion: result.remoteProtocolVersion,
                  localProtocolVersion: result.localProtocolVersion,
                }
              : null,
        });
      }

      const compatSnapshot =
        result.code === 'UNSUPPORTED_PROTOCOL_VERSION'
          ? {
              compatible: false,
              reason: result.messageKey,
              message: `Remote protocol v${result.remoteProtocolVersion || '?'} is incompatible with local v${result.localProtocolVersion || '?'}.`,
            }
          : get().lastCompatibility;

      set({
        isRequestingConnection: false,
        connectionStatus: result.ok
          ? defaultConnectionManager.getConnectionInfo().connectionStatus
          : CONNECTION_STATUS.FAILED,
        activeTransport: null,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        pcInfo: null,
        connectionQuality: null,
        lastCompatibility: compatSnapshot,
        lastError: result.ok
          ? null
          : {
              code: result.code,
              messageKey: result.messageKey,
            },
      });

      return result;
    },

    switchTransport: async (targetTransport, options = {}) => {
      if (get().isRequestingConnection) {
        return { ok: false };
      }

      set({
        isRequestingConnection: true,
        connectionStatus: CONNECTION_STATUS.CONNECTING,
        lastError: null,
      });

      const result = await defaultConnectionManager.switchTransport(targetTransport, options);

      if (result.ok) {
        const parsed = result.pcInfo ? validatePCInfo(result.pcInfo) : null;
        const now = new Date().toISOString();
        set({
          isRequestingConnection: false,
          preferredTransport: targetTransport,
          connectionStatus: CONNECTION_STATUS.CONNECTED,
          activeTransport: result.activeTransport,
          transportStatuses: defaultConnectionManager.getTransportStatuses(),
          pcInfo: parsed?.success ? parsed.data : get().pcInfo,
          connectionQuality: parsed?.success ? parsed.data.connectionQuality ?? 4 : get().connectionQuality,
          connectedAt: get().connectedAt || now,
          lastConnectedAt: now,
          securityStatus: {
            trusted: true,
            activeSession: true,
            paired: true,
            pairingRequired: false,
          },
          lastError: null,
        });
        return result;
      }

      set({
        isRequestingConnection: false,
        connectionStatus: CONNECTION_STATUS.FAILED,
        activeTransport: null,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        pcInfo: null,
        connectionQuality: null,
        securityStatus: {
          ...get().securityStatus,
          activeSession: false,
        },
        lastError: {
          code: result.code,
          messageKey: result.messageKey,
        },
      });
      return result;
    },

    disconnect: async () => {
      await defaultConnectionManager.disconnect();
      set({
        connectionStatus: CONNECTION_STATUS.DISCONNECTED,
        activeTransport: null,
        transportStatuses: defaultConnectionManager.getTransportStatuses(),
        pcInfo: null,
        connectionQuality: null,
        connectedAt: null,
        isRequestingConnection: false,
        isDiscovering: false,
        pairingState: 'idle',
        pendingPairingInfo: null,
        securityStatus: INITIAL_SECURITY_STATUS,
        lastError: null,
      });
    },

    requestMonitorMetrics: async () => {
      return defaultConnectionManager.requestMonitorMetrics();
    },

    clearError: () => {
      defaultConnectionManager.resetFailure();
      set({
        lastError: null,
        pairingState: 'idle',
        connectionStatus: defaultConnectionManager.getConnectionInfo().connectionStatus,
      });
    },
  };
});
