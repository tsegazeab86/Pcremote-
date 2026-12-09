import {
  BLE_ADAPTER_STATES,
  BLE_PERMISSION_STATES,
  CONNECTION_STATUS,
  ERROR_CODES,
  TRANSPORT_TYPES,
  validatePCInfo,
} from '@pc-remote-connect/shared';
import { TRANSPORT_AVAILABILITY } from './TransportRegistry.js';
import { createMobileIdentityManager } from '../security/mobileCryptoCore.js';
import { createBluetoothDiscovery } from './BluetoothDiscovery.js';
import { executeBlePairing, executeBleSessionAuth } from './BluetoothPairing.js';
import { createBluetoothSession } from './BluetoothSession.js';

/**
 * Real Stage 8 BLE GATT Bluetooth Transport Adapter.
 * Reports exact availability in Expo Go vs Expo Development Build vs powered-off/permission-denied states
 * without ever faking connections or displaying fake devices.
 */
export function createBluetoothTransport(options = {}) {
  let identityManager = options.identityManager || createMobileIdentityManager();
  let bleRuntime = options.bleRuntime || null;

  let connectionStatus = CONNECTION_STATUS.DISCONNECTED;
  let activeSession = null;
  let lastCapabilities = {
    runtimeSupported: Boolean(bleRuntime?.manager),
    supported: Boolean(bleRuntime?.manager),
    available: false,
    adapterState: bleRuntime?.manager ? BLE_ADAPTER_STATES.UNKNOWN : BLE_ADAPTER_STATES.UNSUPPORTED,
    permissionState: BLE_PERMISSION_STATES.UNAVAILABLE,
    reasonKey: bleRuntime?.manager
      ? 'dashboard.methods.bluetoothCheckingDesc'
      : bleRuntime?.unavailableReasonKey || 'dashboard.errors.bluetoothDevBuildRequired',
  };

  /** @type {Set<(event: object) => void>} */
  const eventListeners = new Set();

  function emit(event) {
    for (const cb of eventListeners) {
      try {
        cb(event);
      } catch {
        // Ignore listener error
      }
    }
  }

  const discovery = createBluetoothDiscovery({
    getBleRuntime: () => bleRuntime,
    identityManager: () => identityManager,
  });

  function isAvailable() {
    if (connectionStatus === CONNECTION_STATUS.CONNECTED && activeSession) {
      return {
        available: true,
        availabilityStatus: TRANSPORT_AVAILABILITY.CONNECTED,
        reasonKey: 'dashboard.methods.availabilityConnected',
      };
    }

    if (!bleRuntime || !bleRuntime.manager) {
      return {
        available: false,
        availabilityStatus: TRANSPORT_AVAILABILITY.NOT_AVAILABLE,
        reasonKey: bleRuntime?.unavailableReasonKey || 'dashboard.errors.bluetoothDevBuildRequired',
      };
    }

    if (
      lastCapabilities.adapterState === BLE_ADAPTER_STATES.POWERED_OFF ||
      lastCapabilities.permissionState === BLE_PERMISSION_STATES.DENIED ||
      lastCapabilities.permissionState === BLE_PERMISSION_STATES.BLOCKED ||
      lastCapabilities.permissionState === BLE_PERMISSION_STATES.PROMPT_REQUIRED ||
      lastCapabilities.adapterState === BLE_ADAPTER_STATES.UNAUTHORIZED ||
      lastCapabilities.adapterState === BLE_ADAPTER_STATES.UNKNOWN
    ) {
      return {
        available: false,
        availabilityStatus: TRANSPORT_AVAILABILITY.NOT_CONFIGURED,
        reasonKey: lastCapabilities.reasonKey,
      };
    }

    if (lastCapabilities.adapterState === BLE_ADAPTER_STATES.UNSUPPORTED) {
      return {
        available: false,
        availabilityStatus: TRANSPORT_AVAILABILITY.NOT_AVAILABLE,
        reasonKey: lastCapabilities.reasonKey,
      };
    }

    return {
      available: true,
      availabilityStatus: TRANSPORT_AVAILABILITY.READY,
      reasonKey: 'dashboard.methods.bluetoothReadyDesc',
    };
  }

  async function refreshCapabilities() {
    lastCapabilities = await discovery.checkCapabilities();
    emit({
      type: 'BLUETOOTH_CAPABILITIES',
      capabilities: lastCapabilities,
      availability: isAvailable(),
    });
    return lastCapabilities;
  }

  function attachBleStateMonitor() {
    if (!bleRuntime?.manager || typeof bleRuntime.manager.onStateChange !== 'function') return;
    try {
      bleRuntime.manager.onStateChange(() => {
        refreshCapabilities().catch(() => {});
      }, true);
    } catch {
      // Ignore monitor error
    }
  }

  if (bleRuntime) {
    attachBleStateMonitor();
  }

  function attachActiveSession(link, authRes) {
    const session = createBluetoothSession({
      link,
      sessionId: authRes.sessionId,
      expiresAt: authRes.expiresAt,
      sessionKey: authRes.sessionKey,
      pcDeviceId: authRes.pcIdentity?.pcDeviceId,
      onRevoked: (reason) => {
        activeSession = null;
        connectionStatus = CONNECTION_STATUS.DISCONNECTED;
        emit({
          type: 'REVOKED',
          reason,
          messageKey: 'dashboard.errors.sessionRevoked',
        });
      },
      onMetrics: (pcInfo) => {
        emit({ type: 'METRICS', pcInfo });
      },
      onDisconnected: () => {
        if (activeSession === session) {
          activeSession = null;
          connectionStatus = CONNECTION_STATUS.DISCONNECTED;
          emit({ type: 'DISCONNECTED' });
        }
      },
    });

    if (typeof link.setListeners === 'function') {
      link.setListeners({
        onNotificationEnvelope: (env) => session.handleIncomingEnvelope(env),
        onLinkLost: () => session.handleLinkLost(),
      });
    }

    activeSession = session;
    connectionStatus = CONNECTION_STATUS.CONNECTED;
    return session;
  }

  async function pair(pairingOptions = {}) {
    const {
      bleDeviceId,
      pairingCode,
      pcDeviceId: expectedPcDeviceId,
      pcPublicKey: expectedPcPublicKey,
      timeoutMs = 120000,
    } = pairingOptions;

    const caps = await refreshCapabilities();
    if (!caps.runtimeSupported) {
      return {
        ok: false,
        code: ERROR_CODES.BLUETOOTH_UNSUPPORTED,
        messageKey: caps.reasonKey,
      };
    }

    if (caps.permissionState !== BLE_PERMISSION_STATES.GRANTED) {
      const perm = await discovery.requestPermissions();
      await refreshCapabilities();
      if (!perm.ok) {
        return perm;
      }
    }

    if (!bleDeviceId) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        messageKey: 'dashboard.errors.bluetoothSelectDevice',
      };
    }

    if (activeSession) {
      await activeSession.close('replacing_for_pairing');
      activeSession = null;
    }

    connectionStatus = CONNECTION_STATUS.PAIRING;
    const pairRes = await executeBlePairing({
      bleManager: bleRuntime.manager,
      bleDeviceId,
      pairingCode,
      expectedPcDeviceId,
      expectedPcPublicKey,
      identityManager,
      emitEvent: emit,
      timeoutMs,
    });

    if (!pairRes.ok) {
      connectionStatus = CONNECTION_STATUS.FAILED;
      return pairRes;
    }

    attachActiveSession(pairRes.link, pairRes);

    const parsedPcInfo = pairRes.pcInfo ? validatePCInfo(pairRes.pcInfo) : null;
    return {
      ok: true,
      transport: TRANSPORT_TYPES.BLUETOOTH,
      pcInfo: parsedPcInfo?.success ? parsedPcInfo.data : null,
      pcIdentity: pairRes.pcIdentity,
    };
  }

  async function connect(connectOptions = {}) {
    const caps = await refreshCapabilities();
    if (!caps.runtimeSupported) {
      return {
        ok: false,
        code: ERROR_CODES.BLUETOOTH_UNSUPPORTED,
        messageKey: caps.reasonKey,
      };
    }

    if (caps.permissionState !== BLE_PERMISSION_STATES.GRANTED) {
      const perm = await discovery.requestPermissions();
      await refreshCapabilities();
      if (!perm.ok) {
        return perm;
      }
    }

    const recheck = await refreshCapabilities();
    if (recheck.adapterState !== BLE_ADAPTER_STATES.POWERED_ON) {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: recheck.reasonKey,
      };
    }

    let bleDeviceId = connectOptions.bleDeviceId || null;
    let trustedPC = null;

    if (connectOptions.pcDeviceId) {
      trustedPC = await identityManager.getTrustedPC(connectOptions.pcDeviceId);
      if (trustedPC && !bleDeviceId) {
        bleDeviceId = trustedPC.bleDeviceId || null;
      }
    }

    if (!trustedPC && bleDeviceId && typeof identityManager.findTrustedPCByBleDeviceId === 'function') {
      trustedPC = await identityManager.findTrustedPCByBleDeviceId(bleDeviceId);
    }

    if (!trustedPC && !bleDeviceId) {
      const list = await identityManager.listTrustedPCs();
      trustedPC = list.find((item) => item.bleDeviceId) || null;
      if (trustedPC) {
        bleDeviceId = trustedPC.bleDeviceId;
      }
    }

    if (!trustedPC || !bleDeviceId) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REQUIRED,
        messageKey: 'dashboard.errors.pairingRequired',
      };
    }

    if (activeSession) {
      await activeSession.close('reconnecting');
      activeSession = null;
    }

    connectionStatus = CONNECTION_STATUS.CONNECTING;
    const authRes = await executeBleSessionAuth({
      bleManager: bleRuntime.manager,
      bleDeviceId,
      trustedPC,
      identityManager,
    });

    if (!authRes.ok) {
      connectionStatus = CONNECTION_STATUS.FAILED;
      return authRes;
    }

    attachActiveSession(authRes.link, authRes);

    const parsedPcInfo = authRes.pcInfo ? validatePCInfo(authRes.pcInfo) : null;
    return {
      ok: true,
      transport: TRANSPORT_TYPES.BLUETOOTH,
      pcInfo: parsedPcInfo?.success ? parsedPcInfo.data : null,
      pcIdentity: authRes.pcIdentity,
    };
  }

  return {
    id: TRANSPORT_TYPES.BLUETOOTH,

    configureRuntime(runtimeDeps = {}) {
      if (runtimeDeps.identityManager) identityManager = runtimeDeps.identityManager;
      if (runtimeDeps.bleRuntime !== undefined) {
        bleRuntime = runtimeDeps.bleRuntime;
        attachBleStateMonitor();
        refreshCapabilities().catch(() => {});
      }
    },

    getCapabilities() {
      return lastCapabilities;
    },

    refreshCapabilities,
    requestPermissions: async () => {
      const res = await discovery.requestPermissions();
      await refreshCapabilities();
      return res;
    },

    subscribe(listener) {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },

    isAvailable,

    getStatus() {
      return {
        transport: TRANSPORT_TYPES.BLUETOOTH,
        connectionStatus,
        availabilityStatus: isAvailable().availabilityStatus,
      };
    },

    discover: (opts) => discovery.discover(opts),
    stopDiscovery: () => discovery.stopDiscovery(),
    pair,
    connect,

    async send(command) {
      if (!activeSession) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Active authenticated Bluetooth session required.',
        };
      }
      return activeSession.send(command);
    },

    async requestMonitorMetrics() {
      if (!activeSession) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Active authenticated Bluetooth session required.',
        };
      }
      return activeSession.requestMonitorMetrics();
    },

    async disconnect() {
      discovery.stopDiscovery();
      if (activeSession) {
        const current = activeSession;
        activeSession = null;
        await current.close('user_disconnect');
      }
      connectionStatus = CONNECTION_STATUS.DISCONNECTED;
      return {
        ok: true,
        connectionStatus: CONNECTION_STATUS.DISCONNECTED,
      };
    },
  };
}
