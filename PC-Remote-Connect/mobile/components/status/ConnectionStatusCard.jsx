import React from 'react';
import { Text, View } from 'react-native';
import { Wifi, Bluetooth } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { ConnectionBadge } from './ConnectionBadge';

export function ConnectionStatusCard({
  status = 'DISCONNECTED',
  transport = null,
  hostLabel,
  hint,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[
        theme.shadows.card,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: theme.spacing.lg,
          gap: theme.spacing.sm,
        },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.primaryMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {transport === 'BLUETOOTH' ? (
              <Bluetooth size={18} color={theme.colors.secondary} />
            ) : (
              <Wifi size={18} color={theme.colors.primary} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[theme.typography.h3, { color: theme.colors.mainText }]} numberOfLines={1}>
              {hostLabel || t('home.noPcConnected')}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
              {transport || t('common.notConnected')}
            </Text>
          </View>
        </View>
        <ConnectionBadge status={status} />
      </View>

      {hint ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
