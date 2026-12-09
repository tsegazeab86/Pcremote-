import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';

export function NetworkQualityIndicator({ bars = 0, latencyMs = null, label }) {
  const { theme } = useTheme();
  const activeBars = Math.max(0, Math.min(4, bars));

  const barColor =
    activeBars >= 3
      ? theme.colors.success
      : activeBars === 2
      ? theme.colors.warning
      : activeBars === 1
      ? theme.colors.error
      : theme.colors.border;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 18 }}>
        {[1, 2, 3, 4].map((level) => (
          <View
            key={level}
            style={{
              width: 4,
              height: 4 + level * 3,
              borderRadius: 2,
              backgroundColor: level <= activeBars ? barColor : theme.colors.border,
            }}
          />
        ))}
      </View>
      <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
        {latencyMs !== null ? `${latencyMs} ms` : label || '--'}
      </Text>
    </View>
  );
}
