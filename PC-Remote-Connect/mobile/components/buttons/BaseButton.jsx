import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../hooks/useTheme';
import { usePressAnimation } from '../../hooks/useAnimations';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function BaseButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon = null,
  rightIcon = null,
  fullWidth = false,
  accessibilityLabel,
  style,
}) {
  const { theme } = useTheme();
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({
    pressedScale: 0.96,
    pressedOpacity: 0.9,
  });

  const isDisabled = disabled || loading;

  const height = size === 'sm' ? 42 : size === 'lg' ? 54 : theme.spacing.touchTargetMin;
  const paddingHorizontal = size === 'sm' ? 14 : size === 'lg' ? 22 : 18;

  const variantStyles = {
    primary: {
      bg: theme.colors.primary,
      border: theme.colors.primary,
      text: theme.colors.onPrimary,
      shadow: theme.shadows.button,
    },
    secondary: {
      bg: theme.colors.elevated,
      border: theme.colors.border,
      text: theme.colors.mainText,
      shadow: {},
    },
    outline: {
      bg: 'transparent',
      border: theme.colors.primary,
      text: theme.colors.primary,
      shadow: {},
    },
    ghost: {
      bg: 'transparent',
      border: 'transparent',
      text: theme.colors.mainText,
      shadow: {},
    },
    danger: {
      bg: theme.colors.error,
      border: theme.colors.error,
      text: '#FFFFFF',
      shadow: theme.shadows.button,
    },
    gradient: {
      bg: 'transparent',
      border: 'transparent',
      text: '#FFFFFF',
      shadow: theme.shadows.button,
    },
  };

  const current = variantStyles[variant] || variantStyles.primary;

  const handlePress = () => {
    if (isDisabled) return;
    triggerHaptic(variant === 'danger' ? 'medium' : 'light', hapticsEnabled);
    onPress?.();
  };

  const innerContent = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      {loading ? (
        <ActivityIndicator size="small" color={current.text} />
      ) : (
        icon
      )}
      {label ? (
        <Text
          numberOfLines={1}
          style={[
            theme.typography.buttonLabel,
            { color: current.text, opacity: loading ? 0.85 : 1 },
          ]}
        >
          {label}
        </Text>
      ) : null}
      {!loading ? rightIcon : null}
    </View>
  );

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={isDisabled ? undefined : onPressIn}
      onPressOut={isDisabled ? undefined : onPressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        animatedStyle,
        current.shadow,
        {
          minHeight: height,
          borderRadius: theme.radius.md,
          borderWidth: variant === 'outline' || variant === 'secondary' ? 1 : 0,
          borderColor: current.border,
          backgroundColor: variant === 'gradient' ? 'transparent' : current.bg,
          opacity: isDisabled ? 0.5 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {variant === 'gradient' ? (
        <LinearGradient
          colors={theme.gradients.primaryAction.colors}
          start={theme.gradients.primaryAction.start}
          end={theme.gradients.primaryAction.end}
          style={{
            minHeight: height,
            paddingHorizontal,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {innerContent}
        </LinearGradient>
      ) : (
        <View
          style={{
            minHeight: height,
            paddingHorizontal,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {innerContent}
        </View>
      )}
    </AnimatedPressable>
  );
}
