import React, { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolateColor,
} from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { SPRING_PRESETS } from '../../constants/animations';
import { useMotionAllowed } from '../../hooks/useAnimations';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

export function CustomSwitch({ value = false, onValueChange, disabled = false, accessibilityLabel }) {
  const { theme } = useTheme();
  const motionAllowed = useMotionAllowed();
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = motionAllowed
      ? withSpring(value ? 1 : 0, SPRING_PRESETS.snappy)
      : value
      ? 1
      : 0;
  }, [value, motionAllowed, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [theme.colors.elevated, theme.colors.primary]
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 22 }],
  }));

  const handlePress = () => {
    if (disabled) return;
    triggerHaptic('selection', hapticsEnabled);
    onValueChange?.(!value);
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View
        style={[
          trackStyle,
          {
            width: 52,
            height: 30,
            borderRadius: theme.radius.pill,
            padding: 3,
            borderWidth: 1,
            borderColor: value ? theme.colors.primary : theme.colors.border,
            justifyContent: 'center',
          },
        ]}
      >
        <Animated.View
          style={[
            thumbStyle,
            {
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: '#FFFFFF',
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}
