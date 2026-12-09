import React from 'react';
import { ActivityIndicator, Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { usePressAnimation } from '../../hooks/useAnimations';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function IconButton({
  icon,
  onPress,
  size = 48,
  variant = 'surface',
  disabled = false,
  loading = false,
  accessibilityLabel,
  style,
}) {
  const { theme } = useTheme();
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({
    pressedScale: 0.92,
    pressedOpacity: 0.85,
  });

  const isDisabled = disabled || loading;

  const bgMap = {
    surface: theme.colors.surface,
    elevated: theme.colors.elevated,
    primary: theme.colors.primary,
    ghost: 'transparent',
  };

  const handlePress = () => {
    if (isDisabled) return;
    triggerHaptic('light', hapticsEnabled);
    onPress?.();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={isDisabled ? undefined : onPressIn}
      onPressOut={isDisabled ? undefined : onPressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        animatedStyle,
        {
          width: Math.max(size, theme.spacing.touchTargetMin),
          height: Math.max(size, theme.spacing.touchTargetMin),
          borderRadius: theme.radius.md,
          backgroundColor: bgMap[variant] || bgMap.surface,
          borderWidth: variant === 'ghost' ? 0 : 1,
          borderColor: variant === 'primary' ? theme.colors.primary : theme.colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: isDisabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={theme.colors.mainText} /> : icon}
    </AnimatedPressable>
  );
}
