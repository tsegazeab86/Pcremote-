import {
  BLE_ADAPTER_STATES,
  BLE_DISCOVERY_TIMEOUT_MS,
  BLE_PERMISSION_STATES,
  BLE_SERVICE_UUID,
  CONNECTION_STATUS,
  ERROR_CODES,
  TRANSPORT_TYPES,
  rssiToConnectionQuality,
} from '@pc-remote-connect/shared';

function normalizeBlePlxState(rawState) {
  switch (String(rawState || '').toLowerCase()) {
    case 'poweredon':
      return BLE_ADAPTER_STATES.POWERED_ON;
    case 'poweredoff':
      return BLE_ADAPTER_STATES.POWERED_OFF;
    case 'unauthorized':
      return BLE_ADAPTER_STATES.UNAUTHORIZED;
    case 'unsupported':
      return BLE_ADAPTER_STATES.UNSUPPORTED;
    case 'resetting':
      return BLE_ADAPTER_STATES.RESETTING;
    default:
      return BLE_ADAPTER_STATES.UNKNOWN;
  }
}

/**
 * Create BLE permission checker and device scanner bound cleanly to an injected native BLE runtime.
 * Never invents fake devices and never bypasses Android OS permission dialogs.
 */
export function createBluetoothDiscovery({ getBleRuntime, identityManager }) {
  let activeScanStop = null;
  let scanning = false;

  async function checkCapabilities() {
    const runtime = getBleRuntime();
    if (!runtime || !runtime.manager) {
      return {
        runtimeSupported: false,
        supported: false,
        available: false,
        adapterState: BLE_ADAPTER_STATES.UNSUPPORTED,
        permissionState: BLE_PERMISSION_STATES.UNAVAILABLE,
        reasonKey: runtime?.unavailableReasonKey || 'dashboard.errors.bluetoothDevBuildRequired',
      };
    }

    const permissionState = runtime.checkPermissions
      ? await runtime.checkPermissions()
      : BLE_PERMISSION_STATES.GRANTED;

    let rawAdapterState = BLE_ADAPTER_STATES.UNKNOWN;
    try {
      rawAdapterState = await runtime.manager.state();
    } catch {
      rawAdapterState = BLE_ADAPTER_STATES.UNSUPPORTED;
    }

    const adapterState = normalizeBlePlxState(rawAdapterState);

    let reasonKey = 'dashboard.methods.bluetoothReadyDesc';
    if (adapterState === BLE_ADAPTER_STATES.UNSUPPORTED) {
      reasonKey = 'dashboard.errors.bluetoothHardwareUnsupported';
    } else if (permissionState === BLE_PERMISSION_STATES.DENIED || permissionState === BLE_PERMISSION_STATES.BLOCKED) {
      reasonKey = 'dashboard.errors.bluetoothPermissionDenied';
    } else if (permissionState === BLE_PERMISSION_STATES.PROMPT_REQUIRED) {
      reasonKey = 'dashboard.errors.bluetoothPermissionNeeded';
    } else if (adapterState === BLE_ADAPTER_STATES.POWERED_OFF) {
      reasonKey = 'dashboard.errors.bluetoothDisabled';
    } else if (adapterState === BLE_ADAPTER_STATES.UNAUTHORIZED) {
      reasonKey = 'dashboard.errors.bluetoothPermissionDenied';
    }

    const available =
      adapterState === BLE_ADAPTER_STATES.POWERED_ON &&
      permissionState === BLE_PERMISSION_STATES.GRANTED;

    return {
      runtimeSupported: true,
      supported: adapterState !== BLE_ADAPTER_STATES.UNSUPPORTED,
      available,
      adapterState,
      permissionState,
      reasonKey,
    };
  }

  async function requestPermissions() {
    const runtime = getBleRuntime();
    if (!runtime || typeof runtime.requestPermissions !== 'function') {
      return {
        ok: false,
        permissionState: BLE_PERMISSION_STATES.UNAVAILABLE,
        code: ERROR_CODES.BLUETOOTH_UNSUPPORTED,
        messageKey: 'dashboard.errors.bluetoothDevBuildRequired',
      };
    }

    const permissionState = await runtime.requestPermissions();
    const ok = permissionState === BLE_PERMISSION_STATES.GRANTED;
    return {
      ok,
      permissionState,
      ...(ok
        ? {}
        : {
            code: ERROR_CODES.PERMISSION_DENIED,
            messageKey: 'dashboard.errors.bluetoothPermissionDenied',
          }),
    };
  }

  function stopDiscovery() {
    const runtime = getBleRuntime();
    if (typeof activeScanStop === 'function') {
      activeScanStop();
      activeScanStop = null;
    }
    if (runtime?.manager && typeof runtime.manager.stopDeviceScan === 'function') {
      try {
        runtime.manager.stopDeviceScan();
      } catch {
        // Ignore stop errors
      }
    }
    scanning = false;
  }

  async function discover(options = {}) {
    const {
      timeoutMs = BLE_DISCOVERY_TIMEOUT_MS,
      onDeviceFound,
    } = options;

    if (scanning) {
      return {
        ok: false,
        devices: [],
        code: ERROR_CODES.RATE_LIMITED,
        messageKey: 'dashboard.errors.bluetoothAdapterBusy',
      };
    }

    const caps = await checkCapabilities();
    if (!caps.runtimeSupported) {
      return {
        ok: false,
        devices: [],
        code: ERROR_CODES.BLUETOOTH_UNSUPPORTED,
        messageKey: caps.reasonKey,
      };
    }

    if (caps.permissionState !== BLE_PERMISSION_STATES.GRANTED) {
      const permRes = await requestPermissions();
      if (!permRes.ok) {
        return {
          ok: false,
          devices: [],
          code: ERROR_CODES.PERMISSION_DENIED,
          messageKey: permRes.messageKey,
        };
      }
    }

    const recheck = await checkCapabilities();
    if (recheck.adapterState !== BLE_ADAPTER_STATES.POWERED_ON) {
      return {
        ok: false,
        devices: [],
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: recheck.reasonKey,
      };
    }

    const runtime = getBleRuntime();
    const trustedList = await identityManager().listTrustedPCs();
    const trustedByBleId = new Map(
      trustedList.filter((t) => t.bleDeviceId).map((t) => [t.bleDeviceId, t])
    );

    const foundMap = new Map();
    scanning = true;

    return new Promise((resolve) => {
      let settled = false;

      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        stopDiscovery();
        resolve(result);
      };

      const timer = setTimeout(() => {
        finish({
          ok: true,
          devices: Array.from(foundMap.values()),
        });
      }, timeoutMs);

      activeScanStop = () => {
        finish({
          ok: true,
          cancelled: true,
          devices: Array.from(foundMap.values()),
        });
      };

      try {
        runtime.manager.startDeviceScan(
          [BLE_SERVICE_UUID],
          { allowDuplicates: true },
          (error, device) => {
            if (error) {
              finish({
                ok: false,
                devices: Array.from(foundMap.values()),
                code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
                messageKey: 'dashboard.errors.bluetoothDiscoveryFailed',
              });
              return;
            }

            if (!device || !device.id) return;

            const existing = foundMap.get(device.id);
            const trustedRecord = trustedByBleId.get(device.id) || null;
            const deviceName =
              device.name ||
              device.localName ||
              trustedRecord?.pcName ||
              `PC (${device.id.slice(-5)})`;
            const signalQuality = rssiToConnectionQuality(device.rssi);

            const normalized = {
              deviceId: trustedRecord?.pcDeviceId || device.id,
              bleDeviceId: device.id,
              deviceName,
              rssi: typeof device.rssi === 'number' ? device.rssi : existing?.rssi ?? null,
              connectionQuality: signalQuality ?? existing?.connectionQuality ?? null,
              trusted: Boolean(trustedRecord),
              paired: Boolean(trustedRecord),
              transport: TRANSPORT_TYPES.BLUETOOTH,
              connectionStatus: CONNECTION_STATUS.DISCONNECTED,
            };

            foundMap.set(device.id, normalized);
            if (typeof onDeviceFound === 'function') {
              onDeviceFound(normalized);
            }
          }
        );
      } catch {
        finish({
          ok: false,
          devices: [],
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.bluetoothDiscoveryFailed',
        });
      }
    });
  }

  return {
    checkCapabilities,
    requestPermissions,
    discover,
    stopDiscovery,
    isScanning: () => scanning,
  };
}
