import React from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../../hooks/useTheme';
import { usePulseAnimation } from '../../hooks/useAnimations';

export function StatusIndicator({ status = 'DISCONNECTED', size = 10, pulse = false }) {
  const { theme } = useTheme();
  const pulseStyle = usePulseAnimation(pulse || status === 'CONNECTED' || status === 'CONNECTING');

  const colorMap = {
    CONNECTED: theme.colors.success,
    CONNECTING: theme.colors.warning,
    AUTHENTICATING: theme.colors.warning,
    DISCOVERING: theme.colors.primary,
    PAIRING: theme.colors.secondary,
    RECONNECTING: theme.colors.warning,
    FAILED: theme.colors.error,
    DISCONNECTED: theme.colors.secondaryText,
  };

  const dotColor = colorMap[status] || theme.colors.secondaryText;

  return (
    <View style={{ width: size + 6, height: size + 6, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          pulseStyle,
          {
            position: 'absolute',
            width: size + 6,
            height: size + 6,
            borderRadius: (size + 6) / 2,
            backgroundColor: dotColor,
            opacity: 0.25,
          },
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dotColor,
        }}
      />
    </View>
  );
}
