import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function MetricCard({
  label,
  value = '--',
  subtitle,
  icon = null,
  accentColor,
  style,
}) {
  const { theme } = useTheme();
  const tint = accentColor || theme.colors.primary;

  return (
    <View
      style={[
        theme.shadows.card,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: theme.spacing.lg,
          gap: theme.spacing.sm,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
          {label}
        </Text>
        {icon ? (
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.elevated,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </View>
        ) : null}
      </View>

      <Text style={[theme.typography.h1, { color: tint }]} numberOfLines={1}>
        {value}
      </Text>

      {subtitle ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
