import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { triggerHaptic } from '../../services/haptics';

export function SelectionField({ label, options = [], value, onChange, style }) {
  const { theme } = useTheme();
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);

  const handleSelect = (optValue) => {
    triggerHaptic('selection', hapticsEnabled);
    onChange?.(optValue);
  };

  return (
    <View style={[{ gap: 8 }, style]}>
      {label ? (
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>{label}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((opt) => {
          const selected = opt.value === value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => handleSelect(opt.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderRadius: theme.radius.md,
                borderWidth: 1.5,
                borderColor: selected ? theme.colors.primary : theme.colors.border,
                backgroundColor: selected ? theme.colors.primaryMuted : theme.colors.surface,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {selected ? <Check size={15} color={theme.colors.primary} /> : null}
              <Text
                style={[
                  theme.typography.bodySmall,
                  {
                    color: selected ? theme.colors.primary : theme.colors.mainText,
                    fontWeight: selected ? '600' : '500',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
