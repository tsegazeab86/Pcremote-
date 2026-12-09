import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function ElevatedCard({ children, padded = true, style }) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        theme.shadows.floating,
        {
          backgroundColor: theme.colors.elevated,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: padded ? theme.spacing.lg : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
