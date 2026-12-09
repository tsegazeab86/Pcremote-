import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Home, MousePointer2, Keyboard, Monitor, LayoutGrid } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

const TAB_CONFIG = {
  index: { key: 'home', Icon: Home },
  touchpad: { key: 'touchpad', Icon: MousePointer2 },
  keyboard: { key: 'keyboard', Icon: Keyboard },
  screen: { key: 'screen', Icon: Monitor },
  more: { key: 'more', Icon: LayoutGrid },
};

export function CustomTabBar({ state, navigation }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);

  return (
    <View
      style={[
        theme.shadows.floating,
        {
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: Math.max(insets.bottom, 10),
          backgroundColor: theme.colors.tabBarBackground,
          borderRadius: theme.radius.xl,
          borderWidth: 1,
          borderColor: theme.colors.glassBorder,
          flexDirection: 'row',
          paddingHorizontal: 6,
          paddingVertical: 6,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const cfg = TAB_CONFIG[route.name] || { key: route.name, Icon: Home };
        const IconComponent = cfg.Icon;
        const label = t(`nav.${cfg.key}`, route.name);

        const onPress = () => {
          triggerHaptic('selection', hapticsEnabled);
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={label}
            style={{
              flex: 1,
              minHeight: 50,
              borderRadius: theme.radius.lg,
              backgroundColor: isFocused ? theme.colors.primaryMuted : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              paddingVertical: 6,
            }}
          >
            <IconComponent
              size={20}
              color={isFocused ? theme.colors.primary : theme.colors.secondaryText}
            />
            <Text
              numberOfLines={1}
              style={[
                theme.typography.caption,
                {
                  fontSize: 11,
                  color: isFocused ? theme.colors.primary : theme.colors.secondaryText,
                  fontWeight: isFocused ? '700' : '500',
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
