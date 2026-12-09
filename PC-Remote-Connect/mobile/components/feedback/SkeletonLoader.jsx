import React from 'react';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { useShimmerAnimation } from '../../hooks/useAnimations';

export function SkeletonLoader({ width = '100%', height = 18, borderRadius, style }) {
  const { theme } = useTheme();
  const shimmerStyle = useShimmerAnimation(true);

  return (
    <Animated.View
      style={[
        shimmerStyle,
        {
          width,
          height,
          borderRadius: borderRadius ?? theme.radius.sm,
          backgroundColor: theme.colors.elevated,
        },
        style,
      ]}
    />
  );
}
