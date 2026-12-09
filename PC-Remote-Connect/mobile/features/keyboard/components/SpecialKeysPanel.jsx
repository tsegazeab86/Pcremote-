import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CornerDownLeft,
  Delete,
  Space,
} from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePressAnimation } from '../../../hooks/useAnimations';
import { GlassCard, SectionHeader } from '../../../components';
import { FUNCTION_KEYS, SPECIAL_KEYS } from '../constants/keyboardLayouts';
import { ModifierBar } from './ModifierBar';

function getSpecialKeyIcon(keyId, color) {
  switch (keyId) {
    case 'enter':
      return <CornerDownLeft size={15} color={color} />;
    case 'backspace':
      return <Delete size={15} color={color} />;
    case 'space':
      return <Space size={15} color={color} />;
    case 'arrowUp':
      return <ArrowUp size={15} color={color} />;
    case 'arrowDown':
      return <ArrowDown size={15} color={color} />;
    case 'arrowLeft':
      return <ArrowLeft size={15} color={color} />;
    case 'arrowRight':
      return <ArrowRight size={15} color={color} />;
    default:
      return null;
  }
}

function KeyButton({ label, icon = null, onPress, minWidth = '31%', accent = false }) {
  const { theme } = useTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.94 });

  return (
    <Animated.View style={[animatedStyle, { minWidth, flexGrow: 1 }]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{
          minHeight: theme.spacing.touchTargetMin,
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: accent ? theme.colors.primary : theme.colors.border,
          backgroundColor: accent ? theme.colors.primaryMuted : theme.colors.surface,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          paddingHorizontal: 10,
          paddingVertical: 10,
        }}
      >
        {icon}
        <Text
          style={[
            theme.typography.bodySmall,
            {
              color: accent ? theme.colors.primary : theme.colors.mainText,
              fontWeight: '600',
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function SpecialKeysPanel({
  selectedModifiers,
  onToggleModifier,
  onClearModifiers,
  onSendKey,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ gap: theme.spacing.md }}>
      <GlassCard>
        <ModifierBar
          selectedModifiers={selectedModifiers}
          onToggleModifier={onToggleModifier}
          onClearModifiers={onClearModifiers}
        />
      </GlassCard>

      <GlassCard>
        <View style={{ gap: theme.spacing.md }}>
          <SectionHeader title={t('keyboard.specialKeysTitle')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SPECIAL_KEYS.map((item) => {
              const label = t(item.labelKey);
              const isAction = item.id === 'enter';
              return (
                <KeyButton
                  key={item.id}
                  label={label}
                  accent={isAction}
                  icon={getSpecialKeyIcon(
                    item.id,
                    isAction ? theme.colors.primary : theme.colors.mainText
                  )}
                  onPress={() => onSendKey(item.id, label)}
                />
              );
            })}
          </View>
        </View>
      </GlassCard>

      <GlassCard>
        <View style={{ gap: theme.spacing.sm }}>
          <SectionHeader title={t('keyboard.functionKeysTitle')} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
          >
            {FUNCTION_KEYS.map((fnKey) => (
              <KeyButton
                key={fnKey.id}
                label={fnKey.label}
                minWidth={62}
                onPress={() => onSendKey(fnKey.id, fnKey.label)}
              />
            ))}
          </ScrollView>
        </View>
      </GlassCard>
    </View>
  );
}
