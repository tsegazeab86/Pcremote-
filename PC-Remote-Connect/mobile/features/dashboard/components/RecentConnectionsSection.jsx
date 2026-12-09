import React from 'react';
import { View } from 'react-native';
import { Laptop, Plus, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  SectionHeader,
  DeviceCard,
  EmptyState,
  OutlineButton,
  IconButton,
} from '../../../components';

export function RecentConnectionsSection({
  recentConnections = [],
  onPairNewPC,
  onConnectSavedPC,
  onRemoveSavedPC,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SectionHeader
        title={t('dashboard.recentTitle')}
        subtitle={t('dashboard.recentSubtitle')}
      />

      {recentConnections.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          {recentConnections.map((device) => {
            const endpointLabel = [
              device.host ? `${device.host}:${device.port}` : null,
              device.bleDeviceId ? 'BLE' : null,
            ]
              .filter(Boolean)
              .join(' + ');

            return (
              <DeviceCard
                key={device.deviceId}
                deviceName={device.deviceName}
                subtitle={`${endpointLabel || device.preferredTransport} • ${t('dashboard.lastConnectedLabel')}: ${new Date(
                  device.lastConnectedAt
                ).toLocaleDateString()}`}
                status={device.connectionStatus}
                trusted
                onPress={() => onConnectSavedPC?.(device)}
                rightElement={
                  onRemoveSavedPC ? (
                    <IconButton
                      icon={<Trash2 size={16} color={theme.colors.error} />}
                      onPress={() => onRemoveSavedPC(device.deviceId)}
                      accessibilityLabel={t('common.reset')}
                    />
                  ) : null
                }
              />
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon={<Laptop size={24} color={theme.colors.secondaryText} />}
          title={t('dashboard.recentEmptyTitle')}
          description={t('dashboard.recentEmptyDesc')}
          action={
            <OutlineButton
              size="sm"
              label={t('dashboard.pairNewPc')}
              icon={<Plus size={16} color={theme.colors.primary} />}
              onPress={onPairNewPC}
            />
          }
        />
      )}
    </View>
  );
}
