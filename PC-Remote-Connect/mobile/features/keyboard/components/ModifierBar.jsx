import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { RotateCcw } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePressAnimation } from '../../../hooks/useAnimations';
import { MODIFIER_KEYS } from '../constants/keyboardLayouts';

function ModifierChip({ mod, active, onPress }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.94 });

  return (
    <Animated.View style={[animatedStyle, { flex: 1, minWidth: 68 }]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={t(mod.labelKey)}
        style={{
          minHeight: theme.spacing.touchTargetMin,
          borderRadius: theme.radius.md,
          borderWidth: 1.5,
          borderColor: active ? theme.colors.primary : theme.colors.border,
          backgroundColor: active ? theme.colors.primaryMuted : theme.colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 10,
        }}
      >
        <Text
          style={[
            theme.typography.bodySmall,
            {
              color: active ? theme.colors.primary : theme.colors.mainText,
              fontWeight: active ? '700' : '600',
            },
          ]}
        >
          {t(mod.labelKey)}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function ModifierBar({ selectedModifiers, onToggleModifier, onClearModifiers }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, fontWeight: '600' }]}>
          {t('keyboard.modifiersTitle')}
        </Text>
        {selectedModifiers.length > 0 ? (
          <Pressable
            onPress={onClearModifiers}
            hitSlop={8}
            accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <RotateCcw size={13} color={theme.colors.primary} />
            <Text style={[theme.typography.caption, { color: theme.colors.primary, fontWeight: '600' }]}>
              {t('keyboard.clearModifiers')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {MODIFIER_KEYS.map((mod) => (
          <ModifierChip
            key={mod.id}
            mod={mod}
            active={selectedModifiers.includes(mod.id)}
            onPress={() => onToggleModifier(mod.id)}
          />
        ))}
      </View>
    </View>
  );
}
