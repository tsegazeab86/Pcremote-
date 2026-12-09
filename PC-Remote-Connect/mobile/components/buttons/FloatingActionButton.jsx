import React from 'react';
import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../hooks/useTheme';
import { usePressAnimation } from '../../hooks/useAnimations';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FloatingActionButton({
  icon,
  onPress,
  disabled = false,
  accessibilityLabel = 'Floating action',
  style,
}) {
  const { theme } = useTheme();
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({
    pressedScale: 0.92,
    pressedOpacity: 0.92,
  });

  const handlePress = () => {
    if (disabled) return;
    triggerHaptic('medium', hapticsEnabled);
    onPress?.();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={disabled ? undefined : onPressIn}
      onPressOut={disabled ? undefined : onPressOut}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        animatedStyle,
        theme.shadows.floating,
        {
          width: 56,
          height: 56,
          borderRadius: theme.radius.pill,
          overflow: 'hidden',
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={theme.gradients.primaryAction.colors}
        start={theme.gradients.primaryAction.start}
        end={theme.gradients.primaryAction.end}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        {icon}
      </LinearGradient>
    </AnimatedPressable>
  );
}
