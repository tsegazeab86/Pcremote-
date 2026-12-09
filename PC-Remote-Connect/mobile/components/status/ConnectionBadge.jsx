import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { StatusIndicator } from './StatusIndicator';

export function ConnectionBadge({ status = 'DISCONNECTED', label }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const palette = {
    CONNECTED: { bg: theme.colors.successMuted, text: theme.colors.success },
    CONNECTING: { bg: theme.colors.warningMuted, text: theme.colors.warning },
    AUTHENTICATING: { bg: theme.colors.warningMuted, text: theme.colors.warning },
    DISCOVERING: { bg: theme.colors.primaryMuted, text: theme.colors.primary },
    PAIRING: { bg: theme.colors.secondaryMuted, text: theme.colors.secondary },
    RECONNECTING: { bg: theme.colors.warningMuted, text: theme.colors.warning },
    FAILED: { bg: theme.colors.errorMuted, text: theme.colors.error },
    DISCONNECTED: { bg: theme.colors.elevated, text: theme.colors.secondaryText },
  }[status] || { bg: theme.colors.elevated, text: theme.colors.secondaryText };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: theme.radius.pill,
        backgroundColor: palette.bg,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <StatusIndicator status={status} size={7} />
      <Text style={[theme.typography.statusLabel, { color: palette.text }]}>
        {label || t(`status.${status}`, status)}
      </Text>
    </View>
  );
}
