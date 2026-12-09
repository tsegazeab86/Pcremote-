import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AlertTriangle, Command } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePressAnimation } from '../../../hooks/useAnimations';
import { GlassCard, SectionHeader } from '../../../components';
import { WINDOWS_SHORTCUTS } from '../constants/keyboardLayouts';

function ShortcutTile({ shortcut, onPress }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.96 });

  const borderColor = shortcut.destructive ? theme.colors.warning : theme.colors.border;

  return (
    <Animated.View style={[animatedStyle, { width: '48%', flexGrow: 1, minWidth: 148 }]}>
      <Pressable
        onPress={() => onPress(shortcut)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${t(shortcut.titleKey)} (${shortcut.combo})`}
        style={{
          minHeight: 88,
          borderRadius: theme.radius.lg,
          borderWidth: 1.5,
          borderColor,
          backgroundColor: theme.colors.surface,
          padding: 12,
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: theme.radius.sm,
              backgroundColor: shortcut.destructive ? theme.colors.warningMuted : theme.colors.primaryMuted,
            }}
          >
            <Text
              style={[
                theme.typography.caption,
                {
                  color: shortcut.destructive ? theme.colors.warning : theme.colors.primary,
                  fontWeight: '700',
                },
              ]}
            >
              {shortcut.combo}
            </Text>
          </View>
          {shortcut.destructive ? (
            <AlertTriangle size={14} color={theme.colors.warning} />
          ) : (
            <Command size={14} color={theme.colors.secondaryText} />
          )}
        </View>

        <View style={{ gap: 2 }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '700' }]}>
            {t(shortcut.titleKey)}
          </Text>
          <Text
            numberOfLines={2}
            style={[theme.typography.caption, { color: theme.colors.secondaryText }]}
          >
            {t(shortcut.descKey)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function ShortcutsPanel({ onPressShortcut }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <GlassCard>
      <View style={{ gap: theme.spacing.md }}>
        <SectionHeader
          title={t('keyboard.shortcutsTitle')}
          subtitle={t('keyboard.shortcutsSubtitle')}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {WINDOWS_SHORTCUTS.map((shortcut) => (
            <ShortcutTile
              key={shortcut.id}
              shortcut={shortcut}
              onPress={onPressShortcut}
            />
          ))}
        </View>
      </View>
    </GlassCard>
  );
}
