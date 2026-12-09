import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  Bluetooth,
  Camera,
  CheckCircle2,
  KeyRound,
  Monitor,
  QrCode,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react-native';
import {
  BLE_PERMISSION_STATES,
  DEFAULT_WIFI_PORT,
  TRANSPORT_TYPES,
  validateQRPairingPayload,
} from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import { ManualIPSchema } from '../models/pcInfoModel';
import {
  AppHeader,
  DeviceCard,
  EmptyState,
  GlassCard,
  Loader,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  SelectionField,
  StandardCard,
  TextInputField,
  Toast,
} from '../../../components';

export function PairPCScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams();

  const requestPair = useConnectionStore((s) => s.requestPair);
  const requestDiscovery = useConnectionStore((s) => s.requestDiscovery);
  const cancelDiscovery = useConnectionStore((s) => s.cancelDiscovery);
  const refreshTransportStatuses = useConnectionStore((s) => s.refreshTransportStatuses);
  const requestBluetoothPermissions = useConnectionStore((s) => s.requestBluetoothPermissions);
  const bluetoothCapabilities = useConnectionStore((s) => s.bluetoothCapabilities);
  const discoveredDevices = useConnectionStore((s) => s.discoveredDevices);
  const isDiscovering = useConnectionStore((s) => s.isDiscovering);
  const pairingState = useConnectionStore((s) => s.pairingState);
  const pendingPairingInfo = useConnectionStore((s) => s.pendingPairingInfo);
  const isRequestingConnection = useConnectionStore((s) => s.isRequestingConnection);
  const lastError = useConnectionStore((s) => s.lastError);

  const initialMode =
    params?.mode === 'bluetooth' || params?.bleDeviceId
      ? 'bluetooth'
      : params?.host
      ? 'manual'
      : 'qr';

  const [mode, setMode] = useState(initialMode);
  const [permission, requestPermission] = useCameraPermissions();
  const [scannedPayload, setScannedPayload] = useState(null);
  const [scanPaused, setScanPaused] = useState(false);

  const [manualHost, setManualHost] = useState(
    typeof params?.host === 'string' ? params.host : ''
  );
  const [manualPort, setManualPort] = useState(
    typeof params?.port === 'string' ? params.port : String(DEFAULT_WIFI_PORT)
  );
  const [manualCode, setManualCode] = useState('');
  const [manualErrors, setManualErrors] = useState({ host: '', port: '', code: '' });

  const [selectedBleDevice, setSelectedBleDevice] = useState(
    typeof params?.bleDeviceId === 'string'
      ? {
          bleDeviceId: params.bleDeviceId,
          deviceId: typeof params?.pcDeviceId === 'string' ? params.pcDeviceId : params.bleDeviceId,
          deviceName: typeof params?.pcName === 'string' ? params.pcName : 'Windows PC',
        }
      : null
  );
  const [bleCode, setBleCode] = useState('');
  const [bleCodeError, setBleCodeError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    refreshTransportStatuses().catch(() => {});
  }, [refreshTransportStatuses]);

  useEffect(() => {
    if (mode === 'qr' && Platform.OS !== 'web' && permission && !permission.granted && permission.canAskAgain) {
      requestPermission().catch(() => {});
    }
  }, [mode, permission, requestPermission]);

  const handleBarcodeScanned = ({ data }) => {
    if (scanPaused || scannedPayload) return;
    setScanPaused(true);

    try {
      const json = JSON.parse(data);
      const parsed = validateQRPairingPayload(json);
      if (!parsed.success) {
        setToastMsg(t('pairing.errors.invalidQr'));
        return;
      }

      const expMs = new Date(parsed.data.expiresAt).getTime();
      if (Number.isNaN(expMs) || expMs <= Date.now()) {
        setToastMsg(t('dashboard.errors.pairingExpired'));
        return;
      }

      setScannedPayload(parsed.data);
    } catch {
      setToastMsg(t('pairing.errors.invalidQr'));
    }
  };

  const handlePairFromQR = async () => {
    if (!scannedPayload) return;
    const res = await requestPair({
      transport: TRANSPORT_TYPES.WIFI,
      host: scannedPayload.host,
      port: scannedPayload.port,
      tls: scannedPayload.tls,
      pairingId: scannedPayload.pairingId,
      pairingCode: scannedPayload.pairingCode,
      pcDeviceId: scannedPayload.pcDeviceId,
      pcName: scannedPayload.pcName,
      pcPublicKey: scannedPayload.pcPublicKey,
    });
    if (res.ok) {
      setToastMsg(t('pairing.approvedToast'));
      setTimeout(() => router.replace('/'), 600);
    } else if (res.messageKey) {
      setToastMsg(t(res.messageKey));
    }
  };

  const handleManualPair = async () => {
    const ipCheck = ManualIPSchema.safeParse({ host: manualHost, port: manualPort });
    const cleanCode = manualCode.trim().toUpperCase().replace(/[\s-]+/g, '');
    const nextErrors = { host: '', port: '', code: '' };

    if (!ipCheck.success) {
      for (const issue of ipCheck.error.issues) {
        if (issue.path[0] === 'host') nextErrors.host = t(issue.message);
        if (issue.path[0] === 'port') nextErrors.port = t(issue.message);
      }
    }
    if (cleanCode.length < 6) {
      nextErrors.code = t('dashboard.errors.invalidPairingCode');
    }

    if (nextErrors.host || nextErrors.port || nextErrors.code) {
      setManualErrors(nextErrors);
      return;
    }

    setManualErrors({ host: '', port: '', code: '' });
    const res = await requestPair({
      transport: TRANSPORT_TYPES.WIFI,
      host: ipCheck.data.host,
      port: Number(ipCheck.data.port),
      pairingCode: cleanCode,
    });

    if (res.ok) {
      setToastMsg(t('pairing.approvedToast'));
      setTimeout(() => router.replace('/'), 600);
    } else if (res.messageKey) {
      setToastMsg(t(res.messageKey));
    }
  };

  const handleBluetoothScan = async () => {
    const res = await requestDiscovery({ transport: TRANSPORT_TYPES.BLUETOOTH });
    if (!res.ok && res.messageKey) {
      setToastMsg(t(res.messageKey));
    }
  };

  const handleBluetoothPair = async () => {
    if (!selectedBleDevice?.bleDeviceId) {
      setToastMsg(t('dashboard.errors.bluetoothSelectDevice'));
      return;
    }

    const cleanCode = bleCode.trim().toUpperCase().replace(/[\s-]+/g, '');
    if (cleanCode.length < 6) {
      setBleCodeError(t('dashboard.errors.invalidPairingCode'));
      return;
    }

    setBleCodeError('');
    const res = await requestPair({
      transport: TRANSPORT_TYPES.BLUETOOTH,
      bleDeviceId: selectedBleDevice.bleDeviceId,
      pcName: selectedBleDevice.deviceName,
      pairingCode: cleanCode,
    });

    if (res.ok) {
      setToastMsg(t('pairing.approvedToast'));
      setTimeout(() => router.replace('/'), 600);
    } else if (res.messageKey) {
      setToastMsg(t(res.messageKey));
    }
  };

  const bleDevices = discoveredDevices.filter(
    (d) => d.transport === TRANSPORT_TYPES.BLUETOOTH || d.bleDeviceId
  );

  const btNeedsPermission =
    bluetoothCapabilities?.runtimeSupported &&
    bluetoothCapabilities?.permissionState !== BLE_PERMISSION_STATES.GRANTED;

  return (
    <ScreenContainer>
      <Toast
        visible={Boolean(toastMsg)}
        message={toastMsg}
        onDismiss={() => setToastMsg('')}
      />

      <AppHeader
        title={t('pairing.title')}
        subtitle={t('pairing.subtitle')}
        showBack
      />

      <SelectionField
        value={mode}
        onChange={(nextMode) => {
          setMode(nextMode);
          setScanPaused(false);
        }}
        options={[
          { value: 'qr', label: t('pairing.modeQr') },
          { value: 'manual', label: t('pairing.modeManual') },
          { value: 'bluetooth', label: t('pairing.modeBluetooth') },
        ]}
      />

      {isRequestingConnection || pairingState === 'pending_approval' ? (
        <GlassCard style={{ borderColor: theme.colors.primary }}>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <Loader
              label={
                pairingState === 'pending_approval'
                  ? `${t('pairing.awaitingApproval')} ${
                      pendingPairingInfo?.pcName ? `(${pendingPairingInfo.pcName})` : ''
                    }`
                  : t('pairing.requesting')
              }
            />
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
              {t('pairing.approvalHint')}
            </Text>
          </View>
        </GlassCard>
      ) : null}

      {lastError && pairingState === 'rejected' ? (
        <StandardCard style={{ borderColor: theme.colors.error, backgroundColor: theme.colors.errorMuted }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
            {t(lastError.messageKey)}
          </Text>
        </StandardCard>
      ) : null}

      {mode === 'qr' ? (
        scannedPayload ? (
          <GlassCard style={{ borderColor: theme.colors.primary }}>
            <View style={{ gap: theme.spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Monitor size={22} color={theme.colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
                    {scannedPayload.pcName}
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                    {scannedPayload.host}:{scannedPayload.port} • {scannedPayload.pcDeviceId}
                  </Text>
                </View>
                <ShieldCheck size={20} color={theme.colors.success} />
              </View>

              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t('pairing.identityPreviewNotice')}
              </Text>

              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <PrimaryButton
                    label={t('pairing.requestPairBtn')}
                    icon={<CheckCircle2 size={16} color={theme.colors.onPrimary} />}
                    loading={isRequestingConnection}
                    onPress={handlePairFromQR}
                  />
                </View>
                <SecondaryButton
                  label={t('pairing.rescanBtn')}
                  icon={<RefreshCw size={16} color={theme.colors.mainText} />}
                  onPress={() => {
                    setScannedPayload(null);
                    setScanPaused(false);
                  }}
                />
              </View>
            </View>
          </GlassCard>
        ) : Platform.OS === 'web' ? (
          <GlassCard>
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 14 }}>
              <QrCode size={32} color={theme.colors.primary} />
              <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600', textAlign: 'center' }]}>
                {t('pairing.webQrUnavailable')}
              </Text>
              <SecondaryButton
                label={t('pairing.switchManualBtn')}
                onPress={() => setMode('manual')}
              />
            </View>
          </GlassCard>
        ) : !permission?.granted ? (
          <GlassCard>
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 14 }}>
              <Camera size={32} color={theme.colors.primary} />
              <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600', textAlign: 'center' }]}>
                {t('pairing.cameraPermissionTitle')}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
                {t('pairing.cameraPermissionDesc')}
              </Text>
              <PrimaryButton
                label={t('pairing.grantCameraBtn')}
                onPress={requestPermission}
              />
              <SecondaryButton
                label={t('pairing.switchManualBtn')}
                onPress={() => setMode('manual')}
              />
            </View>
          </GlassCard>
        ) : (
          <GlassCard>
            <View style={{ gap: theme.spacing.md }}>
              <View
                style={{
                  height: 280,
                  borderRadius: theme.radius.lg,
                  overflow: 'hidden',
                  borderWidth: 1.5,
                  borderColor: theme.colors.primary,
                  backgroundColor: '#000000',
                }}
              >
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={scanPaused ? undefined : handleBarcodeScanned}
                />
              </View>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
                {t('pairing.scannerHint')}
              </Text>
              {scanPaused ? (
                <SecondaryButton
                  label={t('pairing.rescanBtn')}
                  icon={<RefreshCw size={16} color={theme.colors.mainText} />}
                  onPress={() => setScanPaused(false)}
                />
              ) : null}
            </View>
          </GlassCard>
        )
      ) : mode === 'bluetooth' ? (
        <GlassCard>
          <View style={{ gap: theme.spacing.md }}>
            {!bluetoothCapabilities?.runtimeSupported ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
                <Bluetooth size={28} color={theme.colors.warning} />
                <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600', textAlign: 'center' }]}>
                  {t(bluetoothCapabilities?.reasonKey || 'dashboard.errors.bluetoothDevBuildRequired')}
                </Text>
                <SecondaryButton
                  label={t('pairing.switchManualBtn')}
                  onPress={() => setMode('manual')}
                />
              </View>
            ) : btNeedsPermission ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
                <ShieldAlert size={28} color={theme.colors.warning} />
                <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600', textAlign: 'center' }]}>
                  {t('dashboard.methods.bluetoothPermissionBoxTitle')}
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
                  {t('dashboard.methods.bluetoothPermissionExplanation')}
                </Text>
                <PrimaryButton
                  label={t('dashboard.methods.allowBluetoothBtn')}
                  onPress={requestBluetoothPermissions}
                />
              </View>
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                  <PrimaryButton
                    style={{ flex: 1 }}
                    size="sm"
                    label={t('dashboard.findModal.scanBluetoothButton')}
                    icon={<Radar size={16} color={theme.colors.onPrimary} />}
                    loading={isDiscovering}
                    onPress={handleBluetoothScan}
                  />
                  {isDiscovering ? (
                    <SecondaryButton
                      size="sm"
                      label={t('dashboard.findModal.stopScanButton')}
                      icon={<XCircle size={16} color={theme.colors.mainText} />}
                      onPress={cancelDiscovery}
                    />
                  ) : null}
                </View>

                {bleDevices.length > 0 ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    {bleDevices.map((dev) => (
                      <DeviceCard
                        key={dev.bleDeviceId || dev.deviceId}
                        deviceName={dev.deviceName}
                        subtitle={`BLE${typeof dev.rssi === 'number' ? ` • ${dev.rssi} dBm` : ''}`}
                        status={dev.connectionStatus}
                        trusted={Boolean(dev.trusted)}
                        onPress={() => setSelectedBleDevice(dev)}
                      />
                    ))}
                  </View>
                ) : !isDiscovering ? (
                  <EmptyState
                    icon={<Bluetooth size={24} color={theme.colors.primary} />}
                    title={t('pairing.bleNoDevicesTitle')}
                    description={t('pairing.bleNoDevicesDesc')}
                  />
                ) : null}

                {selectedBleDevice ? (
                  <StandardCard style={{ borderColor: theme.colors.primary, gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Bluetooth size={20} color={theme.colors.primary} />
                      <View style={{ flex: 1 }}>
                        <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
                          {selectedBleDevice.deviceName}
                        </Text>
                        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                          BLE ID: {selectedBleDevice.bleDeviceId}
                        </Text>
                      </View>
                    </View>
                    <TextInputField
                      label={t('pairing.codeLabel')}
                      value={bleCode}
                      onChangeText={setBleCode}
                      placeholder={t('pairing.codePlaceholder')}
                      error={bleCodeError}
                      autoCapitalize="characters"
                      leftIcon={<KeyRound size={18} color={theme.colors.secondaryText} />}
                    />
                    <PrimaryButton
                      label={t('pairing.requestPairBtn')}
                      loading={isRequestingConnection}
                      onPress={handleBluetoothPair}
                    />
                  </StandardCard>
                ) : null}
              </>
            )}
          </View>
        </GlassCard>
      ) : (
        <GlassCard>
          <View style={{ gap: theme.spacing.md }}>
            <TextInputField
              label={t('dashboard.findModal.ipLabel')}
              value={manualHost}
              onChangeText={setManualHost}
              placeholder={t('dashboard.findModal.ipPlaceholder')}
              error={manualErrors.host}
              keyboardType="decimal-pad"
              autoCapitalize="none"
            />
            <TextInputField
              label={t('dashboard.findModal.portLabel')}
              value={manualPort}
              onChangeText={setManualPort}
              placeholder={t('dashboard.findModal.portPlaceholder')}
              error={manualErrors.port}
              keyboardType="number-pad"
              autoCapitalize="none"
            />
            <TextInputField
              label={t('pairing.codeLabel')}
              value={manualCode}
              onChangeText={setManualCode}
              placeholder={t('pairing.codePlaceholder')}
              error={manualErrors.code}
              autoCapitalize="characters"
              leftIcon={<KeyRound size={18} color={theme.colors.secondaryText} />}
            />
            <PrimaryButton
              label={t('pairing.requestPairBtn')}
              loading={isRequestingConnection}
              onPress={handleManualPair}
            />
          </View>
        </GlassCard>
      )}
    </ScreenContainer>
  );
}
