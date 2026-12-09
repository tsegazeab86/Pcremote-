import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { CONNECTION_STATUS, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useConnectionStore } from '../../../store/connectionStore';
import { useScreenStore } from '../store/screenStore';

/**
 * Coordinates screen preview state, Wi-Fi-only guardrails, orientation changes, and unmount cleanup.
 */
export function useScreenStream() {
  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const activeTransport = useConnectionStore((s) => s.activeTransport);
  const pcInfo = useConnectionStore((s) => s.pcInfo);

  const screen = useScreenStore();
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;
  const isWifiConnected = isConnected && activeTransport === TRANSPORT_TYPES.WIFI;

  // Query PC displays & capabilities once an authenticated Wi-Fi connection is open (does NOT auto-start stream)
  useEffect(() => {
    if (isWifiConnected) {
      screen.requestStatus().catch(() => {});
    } else if (!isConnected) {
      screen.resetOnDisconnect();
    }
  }, [isWifiConnected, isConnected]);

  // Lock/unlock screen orientation cleanly when Landscape mode is toggled on Android
  useEffect(() => {
    if (Platform.OS === 'web') return;

    let cancelled = false;
    async function syncOrientation() {
      try {
        if (screen.landscapeLocked) {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
        } else {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
        }
      } catch {
        // Ignore on devices/web environments that restrict orientation locks
      }
    }

    if (!cancelled) {
      syncOrientation();
    }

    return () => {
      cancelled = true;
    };
  }, [screen.landscapeLocked]);

  // Restore portrait orientation safely on screen unmount
  useEffect(() => {
    return () => {
      if (Platform.OS !== 'web') {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      }
    };
  }, []);

  const toggleFullScreen = () => {
    const next = !screen.fullScreen;
    screen.setFullScreen(next);
    if (!next && screen.landscapeLocked) {
      screen.setLandscapeLocked(false);
    }
  };

  const toggleLandscape = () => {
    const next = !screen.landscapeLocked;
    screen.setLandscapeLocked(next);
    if (next && !screen.fullScreen) {
      screen.setFullScreen(true);
    }
  };

  return {
    ...screen,
    connectionStatus,
    activeTransport,
    pcInfo,
    isConnected,
    isWifiConnected,
    toggleFullScreen,
    toggleLandscape,
  };
}
