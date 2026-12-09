import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function StandardCard({ children, padded = true, style }) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        theme.shadows.card,
        {
          backgroundColor: theme.colors.surface,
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
