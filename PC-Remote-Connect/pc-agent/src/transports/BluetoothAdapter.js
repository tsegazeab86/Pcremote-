import { createRequire } from 'node:module';
import si from 'systeminformation';
import { BLE_ADAPTER_STATES } from '@pc-remote-connect/shared';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('ble-adapter');
const require = createRequire(import.meta.url);

/**
 * Inspects host Bluetooth hardware capabilities and loads the native WinRT/HCI peripheral driver safely.
 * Never throws or crashes the PC Agent when Bluetooth hardware or native bindings are unavailable.
 */
export function createBluetoothAdapter(options = {}) {
  let blenoInstance = options.blenoInstance || null;
  let loadError = null;
  let cachedState = options.initialState || (blenoInstance ? blenoInstance.state || BLE_ADAPTER_STATES.UNKNOWN : BLE_ADAPTER_STATES.UNSUPPORTED);
  let detectedHardware = [];

  async function probeHostAdapters() {
    try {
      const devices = await Promise.race([
        si.bluetoothDevices(),
        new Promise((resolve) => setTimeout(() => resolve([]), 1500)),
      ]);
      if (Array.isArray(devices)) {
        detectedHardware = devices.map((d) => ({
          name: d.name || 'Bluetooth Adapter',
          manufacturer: d.manufacturer || null,
          macDevice: d.macDevice || null,
          type: d.type || null,
        }));
      }
    } catch {
      detectedHardware = [];
    }
    return detectedHardware;
  }

  function loadNativePeripheral() {
    if (blenoInstance) {
      return { ok: true, bleno: blenoInstance };
    }

    if (options.disableNativeLoad) {
      loadError = 'Native BLE module disabled by configuration.';
      cachedState = BLE_ADAPTER_STATES.UNSUPPORTED;
      return { ok: false, reason: loadError };
    }

    try {
      const loaded = require('@stoprocent/bleno');
      blenoInstance = loaded;
      cachedState = loaded.state || BLE_ADAPTER_STATES.UNKNOWN;
      loadError = null;
      return { ok: true, bleno: blenoInstance };
    } catch (err) {
      loadError = err instanceof Error ? err.message : 'Unable to load @stoprocent/bleno native BLE driver';
      cachedState = BLE_ADAPTER_STATES.UNSUPPORTED;
      logger.warn('PC Bluetooth BLE Peripheral backend unavailable on this host', {
        platform: process.platform,
        reason: loadError,
      });
      return { ok: false, reason: loadError };
    }
  }

  function setState(nextState) {
    if (typeof nextState === 'string') {
      cachedState = nextState;
    }
  }

  function getCapabilityReport() {
    const supported = Boolean(blenoInstance) && cachedState !== BLE_ADAPTER_STATES.UNSUPPORTED;
    const available = supported && cachedState === BLE_ADAPTER_STATES.POWERED_ON;
    let reason = loadError;
    if (!reason) {
      if (cachedState === BLE_ADAPTER_STATES.POWERED_OFF) {
        reason = 'Windows Bluetooth radio is turned off.';
      } else if (cachedState === BLE_ADAPTER_STATES.UNAUTHORIZED) {
        reason = 'Bluetooth peripheral access is unauthorized by the operating system.';
      } else if (cachedState === BLE_ADAPTER_STATES.UNSUPPORTED) {
        reason = 'Bluetooth adapter does not support BLE Peripheral GATT role.';
      }
    }

    return {
      platform: process.platform,
      nativeModuleLoaded: Boolean(blenoInstance),
      supported,
      available,
      adapterState: cachedState,
      hardwareAdapters: detectedHardware,
      reason: reason || null,
    };
  }

  return {
    probeHostAdapters,
    loadNativePeripheral,
    setState,
    getCapabilityReport,
    getBleno() {
      return blenoInstance;
    },
  };
}
