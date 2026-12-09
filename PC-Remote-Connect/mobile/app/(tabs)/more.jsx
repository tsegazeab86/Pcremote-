import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  PlayCircle,
  Mic,
  FolderSync,
  Clipboard,
  Presentation,
  Globe,
  AppWindow,
  Gamepad2,
  Activity,
  Power,
  Settings,
  Zap,
} from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { ScreenContainer, AppHeader, SearchInput, FeatureCard } from '../../components';

export default function MoreScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const [query, setQuery] = useState('');

  const items = useMemo(
    () => [
      { key: 'media', route: '/more/media', Icon: PlayCircle, accent: theme.colors.primary },
      { key: 'voice', route: '/more/voice', Icon: Mic, accent: theme.colors.secondary },
      { key: 'files', route: '/more/files', Icon: FolderSync, accent: theme.colors.primary },
      { key: 'clipboard', route: '/more/clipboard', Icon: Clipboard, accent: theme.colors.secondary },
      { key: 'presentation', route: '/more/presentation', Icon: Presentation, accent: theme.colors.warning },
      { key: 'browser', route: '/more/browser', Icon: Globe, accent: theme.colors.primary },
      { key: 'launcher', route: '/more/launcher', Icon: AppWindow, accent: theme.colors.primary },
      { key: 'gamepad', route: '/more/gamepad', Icon: Gamepad2, accent: theme.colors.secondary },
      { key: 'monitor', route: '/more/monitor', Icon: Activity, accent: theme.colors.success },
      { key: 'power', route: '/more/power', Icon: Power, accent: theme.colors.danger },
      { key: 'macros', route: '/more/macros', Icon: Zap, accent: theme.colors.warning },
      { key: 'settings', route: '/more/settings', Icon: Settings, accent: theme.colors.success },
    ],
    [theme.colors]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const title = t(`more.sections.${item.key}.title`).toLowerCase();
      const desc = t(`more.sections.${item.key}.desc`).toLowerCase();
      return title.includes(q) || desc.includes(q);
    });
  }, [items, query, t]);

  return (
    <ScreenContainer>
      <AppHeader
        title={t('more.title')}
        subtitle={t('more.subtitle')}
        showStatus={false}
      />

      <SearchInput value={query} onChangeText={setQuery} />

      <View style={{ gap: theme.spacing.sm }}>
        {filtered.map((item) => {
          const IconComponent = item.Icon;
          return (
            <FeatureCard
              key={item.key}
              title={t(`more.sections.${item.key}.title`)}
              description={t(`more.sections.${item.key}.desc`)}
              icon={<IconComponent size={20} color={item.accent} />}
              accentColor={item.accent}
              onPress={() => router.push(item.route)}
            />
          );
        })}
      </View>
    </ScreenContainer>
  );
}
