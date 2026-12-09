import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function Divider({ verticalSpace = 8 }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        height: 1,
        backgroundColor: theme.colors.border,
        marginVertical: verticalSpace,
      }}
    />
  );
}
