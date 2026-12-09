import * as Network from 'expo-network';

/**
 * Runtime network info reader for Expo Go / React Native.
 */
export async function getRuntimeNetworkContext() {
  try {
    const [ip, netState] = await Promise.all([
      Network.getIpAddressAsync(),
      Network.getNetworkStateAsync(),
    ]);
    return {
      ipAddress: ip || null,
      isConnected: Boolean(netState?.isConnected),
      type: netState?.type || null,
    };
  } catch {
    return {
      ipAddress: null,
      isConnected: false,
      type: null,
    };
  }
}
