import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { usePressAnimation } from '../../hooks/useAnimations';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FeatureCard({
  title,
  description,
  icon,
  badge,
  onPress,
  accentColor,
  style,
}) {
  const { theme } = useTheme();
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.97 });
  const iconBg = accentColor ? `${accentColor}22` : theme.colors.primaryMuted;

  const handlePress = () => {
    if (!onPress) return;
    triggerHaptic('selection', hapticsEnabled);
    onPress();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={onPress ? onPressIn : undefined}
      onPressOut={onPress ? onPressOut : undefined}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={[
        animatedStyle,
        theme.shadows.card,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: theme.spacing.lg,
          minHeight: 74,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: theme.radius.md,
            backgroundColor: iconBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[theme.typography.h3, { color: theme.colors.mainText, flexShrink: 1 }]} numberOfLines={1}>
              {title}
            </Text>
            {badge ? (
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  borderRadius: theme.radius.pill,
                  backgroundColor: theme.colors.elevated,
                }}
              >
                <Text style={[theme.typography.statusLabel, { color: theme.colors.secondary }]}>
                  {badge}
                </Text>
              </View>
            ) : null}
          </View>
          {description ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]} numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </View>
      </View>

      {onPress ? <ChevronRight size={18} color={theme.colors.secondaryText} /> : null}
    </AnimatedPressable>
  );
}
