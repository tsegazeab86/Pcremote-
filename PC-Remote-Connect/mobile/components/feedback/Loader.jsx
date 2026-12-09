import React from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../hooks/useTheme';
import { useRotationAnimation } from '../../hooks/useAnimations';

export function Loader({ size = 34, label }) {
  const { theme } = useTheme();
  const spinStyle = useRotationAnimation(true);

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 10 }}>
      <Animated.View style={[spinStyle, { width: size, height: size }]}>
        <Svg width={size} height={size} viewBox="0 0 36 36">
          <Circle
            cx="18"
            cy="18"
            r="14"
            stroke={theme.colors.elevated}
            strokeWidth="3.5"
            fill="none"
          />
          <Circle
            cx="18"
            cy="18"
            r="14"
            stroke={theme.colors.primary}
            strokeWidth="3.5"
            strokeDasharray="55 35"
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
      {label ? (
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>{label}</Text>
      ) : null}
    </View>
  );
}
