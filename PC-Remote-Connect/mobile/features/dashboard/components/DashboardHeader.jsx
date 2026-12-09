import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect, Path, Circle } from 'react-native-svg';
import { Settings } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { IconButton } from '../../../components';

export function DashboardHeader({ onOpenSettings }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surface,
            borderWidth: 1,
            borderColor: theme.colors.glassBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Svg width={28} height={28} viewBox="0 0 28 28">
            <Rect x="3" y="5" width="22" height="14" rx="3" stroke={theme.colors.primary} strokeWidth="2" fill="none" />
            <Path d="M10 23H18M14 19V23" stroke={theme.colors.secondary} strokeWidth="2" strokeLinecap="round" />
            <Circle cx="14" cy="12" r="2.2" fill={theme.colors.primary} />
          </Svg>
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[theme.typography.h1, { color: theme.colors.mainText }]} numberOfLines={1}>
            {t('appName')}
          </Text>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]} numberOfLines={2}>
            {t('dashboard.welcomeTagline')}
          </Text>
        </View>
      </View>

      <IconButton
        icon={<Settings size={20} color={theme.colors.mainText} />}
        onPress={onOpenSettings}
        accessibilityLabel={t('nav.settings')}
      />
    </View>
  );
}
