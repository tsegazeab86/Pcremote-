import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function ProgressBar({ progress = 0, label, showPercent = true, color }) {
  const { theme } = useTheme();
  const clamped = Math.max(0, Math.min(100, Number(progress) || 0));
  const fillColor = color || theme.colors.primary;

  return (
    <View style={{ gap: 6 }}>
      {label || showPercent ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>{label || ''}</Text>
          {showPercent ? (
            <Text style={[theme.typography.caption, { color: theme.colors.mainText }]}>{Math.round(clamped)}%</Text>
          ) : null}
        </View>
      ) : null}
      <View
        style={{
          height: 8,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.elevated,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            width: `${clamped}%`,
            height: '100%',
            borderRadius: theme.radius.pill,
            backgroundColor: fillColor,
          }}
        />
      </View>
    </View>
  );
}
