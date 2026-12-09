import { defaultConnectionManager } from './ConnectionManager.js';
import { mobileIdentityManager } from '../security/mobileIdentityStorage.js';
import { getRuntimeNetworkContext } from './runtimeNetworkInfo.js';
import { createRuntimeBluetoothContext } from './runtimeBluetoothInfo.js';

let initialized = false;

/**
 * Bind React Native Expo SecureStore, ExpoCrypto CSPRNG, Expo Network,
 * and optional BLE GATT native runtime into defaultConnectionManager.
 */
export function initializeMobileRuntimeTransports() {
  if (initialized) return;
  initialized = true;

  defaultConnectionManager.configureWiFiRuntime({
    identityManager: mobileIdentityManager,
    getNetworkContext: getRuntimeNetworkContext,
  });

  defaultConnectionManager.configureBluetoothRuntime({
    identityManager: mobileIdentityManager,
    bleRuntime: createRuntimeBluetoothContext(),
  });
}
