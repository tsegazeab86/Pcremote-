import React from 'react';
import { View } from 'react-native';
import {
  MousePointer2,
  Keyboard,
  Monitor,
  PlayCircle,
  Mic,
  FolderSync,
  Zap,
} from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { SectionHeader, FeatureCard } from '../../../components';

export function QuickActionsGrid({ isConnected, onQuickAction }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const actions = [
    {
      key: 'touchpad',
      route: '/(tabs)/touchpad',
      Icon: MousePointer2,
      color: theme.colors.primary,
    },
    {
      key: 'keyboard',
      route: '/(tabs)/keyboard',
      Icon: Keyboard,
      color: theme.colors.secondary,
    },
    {
      key: 'screen',
      route: '/(tabs)/screen',
      Icon: Monitor,
      color: theme.colors.primary,
    },
    {
      key: 'media',
      route: '/more/media',
      Icon: PlayCircle,
      color: theme.colors.success,
    },
    {
      key: 'voice',
      route: '/more/voice',
      Icon: Mic,
      color: theme.colors.secondary,
    },
    {
      key: 'files',
      route: '/more/files',
      Icon: FolderSync,
      color: theme.colors.warning,
    },
    {
      key: 'macros',
      route: '/more/macros',
      Icon: Zap,
      color: theme.colors.warning,
    },
  ];

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SectionHeader
        title={t('dashboard.quickActionsTitle')}
        subtitle={t('dashboard.quickActionsSubtitle')}
      />

      <View style={{ gap: theme.spacing.sm }}>
        {actions.map(({ key, route, Icon, color }) => (
          <FeatureCard
            key={key}
            title={t(`dashboard.quickActions.${key}.title`)}
            description={t(`dashboard.quickActions.${key}.desc`)}
            badge={isConnected ? undefined : t('dashboard.quickActions.requiresConnectionBadge')}
            icon={<Icon size={20} color={color} />}
            accentColor={color}
            onPress={() => onQuickAction(route)}
          />
        ))}
      </View>
    </View>
  );
}
