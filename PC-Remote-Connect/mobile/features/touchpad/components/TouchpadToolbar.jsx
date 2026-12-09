import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gauge, Sliders, Vibrate, RotateCcw } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';

function ToolbarChip({ icon, label, active = false, onPress }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        flex: 1,
        minHeight: 46,
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: active ? theme.colors.primary : theme.colors.border,
        backgroundColor: active ? theme.colors.primaryMuted : theme.colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
      }}
    >
      {icon}
      <Text
        numberOfLines={1}
        style={[
          theme.typography.caption,
          { fontSize: 10, color: active ? theme.colors.primary : theme.colors.mainText },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function TouchpadToolbar({
  pointerSensitivity,
  hapticFeedback,
  onOpenSensitivity,
  onOpenSettings,
  onToggleHaptics,
  onReset,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const sensLabelMap = {
    low: t('touchpad.sensitivityLow'),
    medium: t('touchpad.sensitivityMedium'),
    high: t('touchpad.sensitivityHigh'),
    custom: t('touchpad.sensitivityCustom'),
  };

  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
      <ToolbarChip
        icon={<Gauge size={16} color={theme.colors.primary} />}
        label={sensLabelMap[pointerSensitivity] || t('touchpad.sensitivityMedium')}
        active
        onPress={onOpenSensitivity}
      />
      <ToolbarChip
        icon={
          <Vibrate
            size={16}
            color={hapticFeedback ? theme.colors.primary : theme.colors.secondaryText}
          />
        }
        label={hapticFeedback ? t('touchpad.hapticsOn') : t('touchpad.hapticsOff')}
        active={hapticFeedback}
        onPress={onToggleHaptics}
      />
      <ToolbarChip
        icon={<Sliders size={16} color={theme.colors.mainText} />}
        label={t('nav.settings')}
        onPress={onOpenSettings}
      />
      <ToolbarChip
        icon={<RotateCcw size={16} color={theme.colors.secondaryText} />}
        label={t('common.reset')}
        onPress={onReset}
      />
    </View>
  );
}
