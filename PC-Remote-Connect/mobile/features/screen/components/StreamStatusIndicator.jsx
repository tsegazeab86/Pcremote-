import React from 'react';
import { Text, View } from 'react-native';
import { Eye } from 'lucide-react-native';
import { SCREEN_STREAM_STATES } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { StatusIndicator } from '../../../components';

export function StreamStatusIndicator({ streamState = SCREEN_STREAM_STATES.IDLE, measuredFps = 0 }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const statusConfig = {
    [SCREEN_STREAM_STATES.STREAMING]: {
      dotStatus: 'CONNECTED',
      bg: theme.colors.successMuted,
      text: theme.colors.success,
      label: `${t('screen.states.streaming')}${measuredFps > 0 ? ` • ${measuredFps} FPS` : ''}`,
      pulse: true,
    },
    [SCREEN_STREAM_STATES.STARTING]: {
      dotStatus: 'CONNECTING',
      bg: theme.colors.warningMuted,
      text: theme.colors.warning,
      label: t('screen.states.starting'),
      pulse: true,
    },
    [SCREEN_STREAM_STATES.STOPPING]: {
      dotStatus: 'CONNECTING',
      bg: theme.colors.warningMuted,
      text: theme.colors.warning,
      label: t('screen.states.stopping'),
      pulse: false,
    },
    [SCREEN_STREAM_STATES.ERROR]: {
      dotStatus: 'FAILED',
      bg: theme.colors.errorMuted,
      text: theme.colors.error,
      label: t('screen.states.error'),
      pulse: false,
    },
    [SCREEN_STREAM_STATES.IDLE]: {
      dotStatus: 'DISCONNECTED',
      bg: theme.colors.elevated,
      text: theme.colors.secondaryText,
      label: t('screen.states.idle'),
      pulse: false,
    },
  }[streamState] || {
    dotStatus: 'DISCONNECTED',
    bg: theme.colors.elevated,
    text: theme.colors.secondaryText,
    label: t('screen.states.idle'),
    pulse: false,
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: theme.radius.pill,
          backgroundColor: statusConfig.bg,
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        <StatusIndicator status={statusConfig.dotStatus} size={7} pulse={statusConfig.pulse} />
        <Text style={[theme.typography.statusLabel, { color: statusConfig.text }]}>
          {statusConfig.label}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 9,
          paddingVertical: 5,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.primaryMuted,
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        <Eye size={13} color={theme.colors.primary} />
        <Text style={[theme.typography.statusLabel, { color: theme.colors.primary }]}>
          {t('screen.viewOnlyBadge')}
        </Text>
      </View>
    </View>
  );
}
