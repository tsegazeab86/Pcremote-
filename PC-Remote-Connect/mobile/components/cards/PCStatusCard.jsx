import React from 'react';
import { Text, View } from 'react-native';
import { Monitor } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { GradientCard } from './GradientCard';
import { ConnectionBadge } from '../status/ConnectionBadge';
import { NetworkQualityIndicator } from '../status/NetworkQualityIndicator';

export function PCStatusCard({
  pcName,
  osVersion,
  status = 'DISCONNECTED',
  transport = null,
  latencyMs = null,
  hint,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <GradientCard>
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: theme.radius.md,
                backgroundColor: theme.colors.primaryMuted,
                borderWidth: 1,
                borderColor: theme.colors.glassBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Monitor size={22} color={theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.h3, { color: theme.colors.mainText }]} numberOfLines={1}>
                {pcName || t('home.noPcConnected')}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
                {osVersion || t('home.pcStatusTitle')}
              </Text>
            </View>
          </View>
          <ConnectionBadge status={status} />
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: theme.spacing.sm,
            borderTopWidth: 1,
            borderTopColor: theme.colors.glassBorder,
          }}
        >
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {transport || t('common.notConnected')}
          </Text>
          <NetworkQualityIndicator
            bars={status === 'CONNECTED' ? 4 : 0}
            latencyMs={latencyMs}
            label={t('common.notConnected')}
          />
        </View>

        {hint ? (
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
            {hint}
          </Text>
        ) : null}
      </View>
    </GradientCard>
  );
}
