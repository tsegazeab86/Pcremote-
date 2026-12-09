import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { BLE_PERMISSION_STATES } from '@pc-remote-connect/shared';

/**
 * Safely detects whether the native `react-native-ble-plx` module exists in this runtime.
 * Returns null manager inside Expo Go or Web (with explicit Expo Development Build explanation)
 * so the app never crashes when native BLE modules are absent.
 */
export function createRuntimeBluetoothContext() {
  if (Platform.OS === 'web') {
    return {
      manager: null,
      unavailableReasonKey: 'dashboard.errors.bluetoothWebUnsupported',
      checkPermissions: async () => BLE_PERMISSION_STATES.UNAVAILABLE,
      requestPermissions: async () => BLE_PERMISSION_STATES.UNAVAILABLE,
    };
  }

  // Standard Expo Go omits custom native modules such as react-native-ble-plx
  if (!NativeModules || !NativeModules.BlePlx) {
    return {
      manager: null,
      unavailableReasonKey: 'dashboard.errors.bluetoothDevBuildRequired',
      checkPermissions: async () => BLE_PERMISSION_STATES.UNAVAILABLE,
      requestPermissions: async () => BLE_PERMISSION_STATES.UNAVAILABLE,
    };
  }

  let manager = null;
  try {
    const { BleManager } = require('react-native-ble-plx');
    manager = new BleManager();
  } catch {
    return {
      manager: null,
      unavailableReasonKey: 'dashboard.errors.bluetoothDevBuildRequired',
      checkPermissions: async () => BLE_PERMISSION_STATES.UNAVAILABLE,
      requestPermissions: async () => BLE_PERMISSION_STATES.UNAVAILABLE,
    };
  }

  async function checkPermissions() {
    if (Platform.OS !== 'android') return BLE_PERMISSION_STATES.GRANTED;
    const apiLevel = Number(Platform.Version) || 0;

    try {
      if (apiLevel >= 31) {
        const scan = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN);
        const connect = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
        return scan && connect
          ? BLE_PERMISSION_STATES.GRANTED
          : BLE_PERMISSION_STATES.PROMPT_REQUIRED;
      }
      const loc = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      return loc ? BLE_PERMISSION_STATES.GRANTED : BLE_PERMISSION_STATES.PROMPT_REQUIRED;
    } catch {
      return BLE_PERMISSION_STATES.UNAVAILABLE;
    }
  }

  async function requestPermissions() {
    if (Platform.OS !== 'android') return BLE_PERMISSION_STATES.GRANTED;
    const apiLevel = Number(Platform.Version) || 0;

    try {
      if (apiLevel >= 31) {
        const results = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]);
        const scan = results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN];
        const connect = results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT];
        if (
          scan === PermissionsAndroid.RESULTS.GRANTED &&
          connect === PermissionsAndroid.RESULTS.GRANTED
        ) {
          return BLE_PERMISSION_STATES.GRANTED;
        }
        if (
          scan === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ||
          connect === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
        ) {
          return BLE_PERMISSION_STATES.BLOCKED;
        }
        return BLE_PERMISSION_STATES.DENIED;
      }

      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
      );
      if (res === PermissionsAndroid.RESULTS.GRANTED) {
        return BLE_PERMISSION_STATES.GRANTED;
      }
      if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        return BLE_PERMISSION_STATES.BLOCKED;
      }
      return BLE_PERMISSION_STATES.DENIED;
    } catch {
      return BLE_PERMISSION_STATES.UNAVAILABLE;
    }
  }

  return {
    manager,
    unavailableReasonKey: null,
    checkPermissions,
    requestPermissions,
  };
}
