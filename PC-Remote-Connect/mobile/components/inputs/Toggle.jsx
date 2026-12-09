import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { CustomSwitch } from './CustomSwitch';

export function Toggle({
  title,
  description,
  value = false,
  onValueChange,
  disabled = false,
  icon = null,
}) {
  const { theme } = useTheme();

  return (
    <Pressable
      onPress={() => !disabled && onValueChange?.(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value, disabled }}
      style={{
        minHeight: theme.spacing.touchTargetMin,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingVertical: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        {icon ? (
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.elevated,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </View>
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600' }]}>
            {title}
          </Text>
          {description ? (
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
              {description}
            </Text>
          ) : null}
        </View>
      </View>

      <CustomSwitch value={value} onValueChange={onValueChange} disabled={disabled} accessibilityLabel={title} />
    </Pressable>
  );
}
