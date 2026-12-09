import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../hooks/useTheme';

export function GradientCard({ children, gradientConfig, padded = true, style }) {
  const { theme } = useTheme();
  const cfg = gradientConfig || theme.gradients.heroCard;

  return (
    <LinearGradient
      colors={cfg.colors}
      start={cfg.start}
      end={cfg.end}
      style={[
        theme.shadows.card,
        {
          borderRadius: theme.radius.xl,
          borderWidth: 1,
          borderColor: theme.colors.glassBorder,
          padding: padded ? theme.spacing.xl : 0,
        },
        style,
      ]}
    >
      {children}
    </LinearGradient>
  );
}
