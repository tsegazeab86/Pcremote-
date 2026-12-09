import React from 'react';
import { Text, View } from 'react-native';
import { Radar, Wifi, Bluetooth, QrCode, ShieldAlert, XCircle } from 'lucide-react-native';
import { BLE_PERMISSION_STATES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  Modal,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  OutlineButton,
  TextInputField,
  Divider,
  Loader,
  DeviceCard,
} from '../../../components';

export function FindPCModal({
  visible,
  onClose,
  preferredTransport,
  isDiscovering,
  discoveredDevices = [],
  transportStatuses = [],
  bluetoothCapabilities,
  manualHost,
  onChangeManualHost,
  manualPort,
  onChangeManualPort,
  manualErrors,
  onScan,
  onCancelScan,
  onRequestBluetoothPermissions,
  onSelectDiscoveredDevice,
  onOpenQRPairing,
  onManualConnect,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const btPermissionNeeded =
    bluetoothCapabilities?.runtimeSupported &&
    bluetoothCapabilities?.permissionState !== BLE_PERMISSION_STATES.GRANTED;

  const btUnavailableReason =
    bluetoothCapabilities && !bluetoothCapabilities.available && bluetoothCapabilities.reasonKey
      ? t(bluetoothCapabilities.reasonKey)
      : null;

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('dashboard.findModal.title')}
      footer={<SecondaryButton label={t('common.close')} onPress={onClose} />}
    >
      <View style={{ gap: theme.spacing.md }}>
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
          {t('dashboard.findModal.subtitle')}
        </Text>

        <OutlineButton
          size="sm"
          label={t('pairing.scanQrBtn')}
          icon={<QrCode size={16} color={theme.colors.primary} />}
          onPress={onOpenQRPairing}
        />

        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {transportStatuses
            .filter((item) => item.id !== TRANSPORT_TYPES.AUTO)
            .map((item) => (
              <View
                key={item.id}
                style={{
                  flex: 1,
                  padding: 10,
                  borderRadius: theme.radius.md,
                  backgroundColor: theme.colors.elevated,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  gap: 4,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {item.id === TRANSPORT_TYPES.WIFI ? (
                    <Wifi size={14} color={theme.colors.primary} />
                  ) : (
                    <Bluetooth size={14} color={theme.colors.secondary} />
                  )}
                  <Text style={[theme.typography.caption, { color: theme.colors.mainText, fontWeight: '600' }]}>
                    {item.id}
                  </Text>
                </View>
                <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={2}>
                  {item.available
                    ? t('dashboard.methods.availabilityReady')
                    : t(item.reasonKey || 'dashboard.methods.availabilityNotConfigured')}
                </Text>
              </View>
            ))}
        </View>

        {btPermissionNeeded ? (
          <View
            style={{
              padding: 12,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.elevated,
              borderWidth: 1,
              borderColor: theme.colors.warning,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={16} color={theme.colors.warning} />
              <Text style={[theme.typography.caption, { color: theme.colors.mainText, fontWeight: '600', flex: 1 }]}>
                {t('dashboard.methods.bluetoothPermissionBoxTitle')}
              </Text>
            </View>
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
              {t('dashboard.methods.bluetoothPermissionExplanation')}
            </Text>
            <OutlineButton
              size="sm"
              label={t('dashboard.methods.allowBluetoothBtn')}
              icon={<Bluetooth size={15} color={theme.colors.primary} />}
              onPress={onRequestBluetoothPermissions}
            />
          </View>
        ) : btUnavailableReason && preferredTransport === TRANSPORT_TYPES.BLUETOOTH ? (
          <Text style={[theme.typography.caption, { color: theme.colors.warning }]}>
            {btUnavailableReason}
          </Text>
        ) : null}

        {isDiscovering ? (
          <View style={{ paddingVertical: 14, gap: theme.spacing.sm }}>
            <Loader
              label={
                preferredTransport === TRANSPORT_TYPES.BLUETOOTH
                  ? t('dashboard.findModal.bluetoothScanning')
                  : t('dashboard.findModal.discoveryScanning')
              }
            />
            {onCancelScan ? (
              <SecondaryButton
                size="sm"
                label={t('dashboard.findModal.stopScanButton')}
                icon={<XCircle size={15} color={theme.colors.mainText} />}
                onPress={onCancelScan}
              />
            ) : null}
          </View>
        ) : discoveredDevices.length > 0 ? (
          <View style={{ gap: theme.spacing.sm }}>
            {discoveredDevices.map((dev) => {
              const isBle = dev.transport === TRANSPORT_TYPES.BLUETOOTH || (!dev.host && dev.bleDeviceId);
              const endpointText = dev.host
                ? `${dev.host}:${dev.port}`
                : `BLE${typeof dev.rssi === 'number' ? ` (${dev.rssi} dBm)` : ''}`;

              return (
                <DeviceCard
                  key={dev.bleDeviceId || dev.deviceId}
                  deviceName={dev.deviceName}
                  subtitle={`${isBle ? 'Bluetooth' : 'Wi-Fi'} • ${endpointText} • ${
                    dev.trusted ? t('dashboard.security.trustedYes') : t('dashboard.security.pairingSetupNeeded')
                  }`}
                  status={dev.connectionStatus}
                  trusted={Boolean(dev.trusted)}
                  onPress={() => onSelectDiscoveredDevice?.(dev)}
                />
              );
            })}
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              <SecondaryButton
                style={{ flex: 1 }}
                size="sm"
                label={t('dashboard.findModal.scanWifiButton')}
                onPress={() => onScan?.(TRANSPORT_TYPES.WIFI)}
              />
              <SecondaryButton
                style={{ flex: 1 }}
                size="sm"
                label={t('dashboard.findModal.scanBluetoothButton')}
                onPress={() => onScan?.(TRANSPORT_TYPES.BLUETOOTH)}
              />
            </View>
          </View>
        ) : (
          <EmptyState
            icon={<Radar size={24} color={theme.colors.primary} />}
            title={t('dashboard.findModal.noDevicesTitle')}
            description={t('dashboard.findModal.noDevicesDesc')}
            action={
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm, width: '100%' }}>
                <SecondaryButton
                  style={{ flex: 1 }}
                  size="sm"
                  label={t('dashboard.findModal.scanWifiButton')}
                  onPress={() => onScan?.(TRANSPORT_TYPES.WIFI)}
                />
                <SecondaryButton
                  style={{ flex: 1 }}
                  size="sm"
                  label={t('dashboard.findModal.scanBluetoothButton')}
                  onPress={() => onScan?.(TRANSPORT_TYPES.BLUETOOTH)}
                />
              </View>
            }
          />
        )}

        <Divider />

        <View style={{ gap: theme.spacing.sm }}>
          <Text style={[theme.typography.caption, { color: theme.colors.mainText, fontWeight: '700' }]}>
            {t('dashboard.findModal.manualTitle')}
          </Text>
          <TextInputField
            label={t('dashboard.findModal.ipLabel')}
            value={manualHost}
            onChangeText={onChangeManualHost}
            placeholder={t('dashboard.findModal.ipPlaceholder')}
            error={manualErrors?.host}
            keyboardType="decimal-pad"
            autoCapitalize="none"
          />
          <TextInputField
            label={t('dashboard.findModal.portLabel')}
            value={manualPort}
            onChangeText={onChangeManualPort}
            placeholder={t('dashboard.findModal.portPlaceholder')}
            error={manualErrors?.port}
            keyboardType="number-pad"
            autoCapitalize="none"
          />
          <PrimaryButton
            size="sm"
            label={t('dashboard.findModal.connectManualBtn')}
            onPress={onManualConnect}
          />
        </View>
      </View>
    </Modal>
  );
}
