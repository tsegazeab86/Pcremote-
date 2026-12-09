import React from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { useEntranceAnimation } from '../../hooks/useAnimations';

export function GlassCard({ children, delay = 0, padded = true, style }) {
  const { theme } = useTheme();
  const entranceStyle = useEntranceAnimation({ delay });

  return (
    <Animated.View
      style={[
        entranceStyle,
        theme.shadows.card,
        {
          backgroundColor: theme.colors.glassSurface,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.glassBorder,
          padding: padded ? theme.spacing.lg : 0,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <View>{children}</View>
    </Animated.View>
  );
}
