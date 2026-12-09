import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { CONNECTION_STATUS, ERROR_CODES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useConnectionStore } from '../../../store/connectionStore';
import { useTranslation } from '../../../hooks/useTranslation';
import { ManualIPSchema, formatConnectionDuration } from '../models/pcInfoModel';

export function useDashboard() {
  const router = useRouter();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const preferredTransport = useConnectionStore((s) => s.preferredTransport);
  const activeTransport = useConnectionStore((s) => s.activeTransport);
  const pcInfo = useConnectionStore((s) => s.pcInfo);
  const connectionQuality = useConnectionStore((s) => s.connectionQuality);
  const connectedAt = useConnectionStore((s) => s.connectedAt);
  const recentConnections = useConnectionStore((s) => s.recentConnections);
  const discoveredDevices = useConnectionStore((s) => s.discoveredDevices);
  const transportStatuses = useConnectionStore((s) => s.transportStatuses);
  const bluetoothCapabilities = useConnectionStore((s) => s.bluetoothCapabilities);
  const securityStatus = useConnectionStore((s) => s.securityStatus);
  const isRequestingConnection = useConnectionStore((s) => s.isRequestingConnection);
  const isDiscovering = useConnectionStore((s) => s.isDiscovering);
  const lastError = useConnectionStore((s) => s.lastError);

  const setPreferredTransport = useConnectionStore((s) => s.setPreferredTransport);
  const refreshTransportStatuses = useConnectionStore((s) => s.refreshTransportStatuses);
  const requestBluetoothPermissions = useConnectionStore((s) => s.requestBluetoothPermissions);
  const requestDiscovery = useConnectionStore((s) => s.requestDiscovery);
  const cancelDiscovery = useConnectionStore((s) => s.cancelDiscovery);
  const requestConnect = useConnectionStore((s) => s.requestConnect);
  const switchTransport = useConnectionStore((s) => s.switchTransport);
  const disconnect = useConnectionStore((s) => s.disconnect);
  const clearError = useConnectionStore((s) => s.clearError);
  const removeTrustedPC = useConnectionStore((s) => s.removeTrustedPC);

  const [findModalVisible, setFindModalVisible] = useState(false);
  const [manualHost, setManualHost] = useState('');
  const [manualPort, setManualPort] = useState('48720');
  const [manualErrors, setManualErrors] = useState({ host: '', port: '' });
  const [toastMessage, setToastMessage] = useState('');
  const [pendingRoute, setPendingRoute] = useState(null);
  const [durationLabel, setDurationLabel] = useState(null);

  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  useEffect(() => {
    refreshTransportStatuses().catch(() => {});
  }, [refreshTransportStatuses]);

  useEffect(() => {
    if (!isConnected || !connectedAt) {
      setDurationLabel(null);
      return;
    }
    setDurationLabel(formatConnectionDuration(connectedAt));
    const interval = setInterval(() => {
      setDurationLabel(formatConnectionDuration(connectedAt));
    }, 1000);
    return () => clearInterval(interval);
  }, [isConnected, connectedAt]);

  const handleRequestBluetoothPermissions = useCallback(async () => {
    const res = await requestBluetoothPermissions();
    if (res.ok) {
      setToastMessage(t('dashboard.methods.bluetoothPermissionsGranted'));
    } else if (res.messageKey) {
      setToastMessage(t(res.messageKey));
    }
    return res;
  }, [requestBluetoothPermissions, t]);

  const handleSwitchTransport = useCallback(
    async (targetTransport) => {
      const activeTrusted = recentConnections.find((item) => item.deviceId === pcInfo?.deviceId) || recentConnections[0];
      const res = await switchTransport(targetTransport, {
        pcDeviceId: pcInfo?.deviceId || activeTrusted?.deviceId,
        host: activeTrusted?.host,
        port: activeTrusted?.port,
        tls: activeTrusted?.tls,
        bleDeviceId: activeTrusted?.bleDeviceId,
      });

      if (res.ok) {
        const label =
          res.activeTransport === TRANSPORT_TYPES.BLUETOOTH
            ? t('dashboard.methods.bluetoothName')
            : t('dashboard.methods.wifiName');
        setToastMessage(`${t('dashboard.methods.switchedTransportToast')} ${label}`);
      } else if (res.messageKey) {
        setToastMessage(t(res.messageKey));
      }
      return res;
    },
    [pcInfo?.deviceId, recentConnections, switchTransport, t]
  );

  const handleSelectTransport = useCallback(
    async (transportId) => {
      if (
        isConnected &&
        (transportId === TRANSPORT_TYPES.WIFI || transportId === TRANSPORT_TYPES.BLUETOOTH) &&
        activeTransport !== transportId
      ) {
        await handleSwitchTransport(transportId);
        return;
      }

      setPreferredTransport(transportId);
      const btReady = transportStatuses.find((item) => item.id === TRANSPORT_TYPES.BLUETOOTH)?.available;
      const keyMap = {
        [TRANSPORT_TYPES.WIFI]: 'dashboard.methods.wifiSelectedToast',
        [TRANSPORT_TYPES.BLUETOOTH]: btReady
          ? 'dashboard.methods.bluetoothReadySelectedToast'
          : 'dashboard.methods.bluetoothSelectedToast',
        [TRANSPORT_TYPES.AUTO]: 'dashboard.methods.autoSelectedToast',
      };
      setToastMessage(t(keyMap[transportId] || 'dashboard.methods.autoSelectedToast'));
    },
    [activeTransport, handleSwitchTransport, isConnected, setPreferredTransport, t, transportStatuses]
  );

  const handleConnect = useCallback(async () => {
    const res = await requestConnect({ transport: preferredTransport });
    if (!res.ok) {
      if (res.code === ERROR_CODES.PAIRING_REQUIRED) {
        setFindModalVisible(false);
        router.push(
          preferredTransport === TRANSPORT_TYPES.BLUETOOTH
            ? { pathname: '/pair', params: { mode: 'bluetooth' } }
            : '/pair'
        );
      }
      if (res.messageKey) {
        setToastMessage(t(res.messageKey));
      }
    }
  }, [preferredTransport, requestConnect, router, t]);

  const handleDisconnect = useCallback(async () => {
    await disconnect();
    setToastMessage(t('status.DISCONNECTED'));
  }, [disconnect, t]);

  const handleScan = useCallback(
    async (overrideTransport) => {
      const target =
        typeof overrideTransport === 'string' ? overrideTransport : preferredTransport;
      const res = await requestDiscovery({
        transport: target,
        port: Number(manualPort) || 48720,
      });
      if (!res.ok && res.messageKey) {
        setToastMessage(t(res.messageKey));
      }
    },
    [manualPort, preferredTransport, requestDiscovery, t]
  );

  const handleCancelScan = useCallback(() => {
    cancelDiscovery();
  }, [cancelDiscovery]);

  const handleManualConnect = useCallback(async () => {
    const parsed = ManualIPSchema.safeParse({
      host: manualHost,
      port: manualPort,
    });
    if (!parsed.success) {
      const nextErrors = { host: '', port: '' };
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === 'host') nextErrors.host = t(issue.message);
        if (issue.path[0] === 'port') nextErrors.port = t(issue.message);
      }
      setManualErrors(nextErrors);
      return;
    }

    setManualErrors({ host: '', port: '' });
    const res = await requestConnect({
      transport: TRANSPORT_TYPES.WIFI,
      host: parsed.data.host,
      port: Number(parsed.data.port),
    });

    if (res.ok) {
      setFindModalVisible(false);
      return;
    }

    if (res.code === ERROR_CODES.PAIRING_REQUIRED) {
      setFindModalVisible(false);
      router.push({
        pathname: '/pair',
        params: { host: parsed.data.host, port: parsed.data.port },
      });
    }
    if (res.messageKey) {
      setToastMessage(t(res.messageKey));
    }
  }, [manualHost, manualPort, requestConnect, router, t]);

  const handleSelectDiscoveredDevice = useCallback(
    async (device) => {
      const useBluetooth =
        device.transport === TRANSPORT_TYPES.BLUETOOTH ||
        (!device.host && Boolean(device.bleDeviceId));

      if (device.trusted) {
        const res = await requestConnect({
          transport: useBluetooth ? TRANSPORT_TYPES.BLUETOOTH : TRANSPORT_TYPES.WIFI,
          host: device.host,
          port: device.port,
          tls: Boolean(device.tlsEnabled),
          bleDeviceId: device.bleDeviceId,
          pcDeviceId: device.deviceId,
        });
        if (res.ok) {
          setFindModalVisible(false);
          return;
        }
        if (res.messageKey) setToastMessage(t(res.messageKey));
        if (res.code !== ERROR_CODES.PAIRING_REQUIRED) return;
      }

      setFindModalVisible(false);
      if (useBluetooth) {
        router.push({
          pathname: '/pair',
          params: {
            mode: 'bluetooth',
            bleDeviceId: device.bleDeviceId,
            pcName: device.deviceName,
            pcDeviceId: device.deviceId,
          },
        });
        return;
      }

      router.push({
        pathname: '/pair',
        params: { host: device.host, port: String(device.port) },
      });
    },
    [requestConnect, router, t]
  );

  const handleConnectSavedPC = useCallback(
    async (saved) => {
      const transportToUse =
        preferredTransport === TRANSPORT_TYPES.BLUETOOTH && saved.bleDeviceId
          ? TRANSPORT_TYPES.BLUETOOTH
          : !saved.host && saved.bleDeviceId
          ? TRANSPORT_TYPES.BLUETOOTH
          : preferredTransport === TRANSPORT_TYPES.AUTO
          ? TRANSPORT_TYPES.AUTO
          : TRANSPORT_TYPES.WIFI;

      const res = await requestConnect({
        transport: transportToUse,
        host: saved.host,
        port: saved.port,
        tls: Boolean(saved.tls),
        bleDeviceId: saved.bleDeviceId,
        pcDeviceId: saved.deviceId,
      });
      if (!res.ok && res.messageKey) {
        setToastMessage(t(res.messageKey));
      }
    },
    [preferredTransport, requestConnect, t]
  );

  const openPairScreen = useCallback(() => {
    setFindModalVisible(false);
    router.push(
      preferredTransport === TRANSPORT_TYPES.BLUETOOTH
        ? { pathname: '/pair', params: { mode: 'bluetooth' } }
        : '/pair'
    );
  }, [preferredTransport, router]);

  const handleQuickActionPress = useCallback(
    (route) => {
      if (isConnected) {
        router.push(route);
        return;
      }
      setPendingRoute(route);
    },
    [isConnected, router]
  );

  const confirmOpenPreviewRoute = useCallback(() => {
    if (pendingRoute) {
      const target = pendingRoute;
      setPendingRoute(null);
      router.push(target);
    }
  }, [pendingRoute, router]);

  return {
    connectionStatus,
    preferredTransport,
    activeTransport,
    pcInfo,
    connectionQuality,
    durationLabel,
    recentConnections,
    discoveredDevices,
    transportStatuses,
    bluetoothCapabilities,
    securityStatus,
    isRequestingConnection,
    isDiscovering,
    isConnected,
    lastError,
    findModalVisible,
    setFindModalVisible,
    manualHost,
    setManualHost,
    manualPort,
    setManualPort,
    manualErrors,
    toastMessage,
    setToastMessage,
    pendingRoute,
    setPendingRoute,
    handleSelectTransport,
    handleRequestBluetoothPermissions,
    handleSwitchTransport,
    handleConnect,
    handleDisconnect,
    handleScan,
    handleCancelScan,
    handleManualConnect,
    handleSelectDiscoveredDevice,
    handleConnectSavedPC,
    removeTrustedPC,
    openPairScreen,
    handleQuickActionPress,
    confirmOpenPreviewRoute,
    openSettings: () => router.push('/more/settings'),
    clearError,
  };
}
