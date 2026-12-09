import React from 'react';
import { Text, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { SelectionField, IconButton, ProgressBar } from '../../../components';

export function SensitivityControl({
  pointerSensitivity,
  customSensitivity,
  scrollSensitivity,
  onChangePointerSensitivity,
  onChangeCustomSensitivity,
  onChangeScrollSensitivity,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const pointerPercent =
    pointerSensitivity === 'low'
      ? 30
      : pointerSensitivity === 'medium'
      ? 55
      : pointerSensitivity === 'high'
      ? 85
      : Math.round(((customSensitivity - 0.4) / 2.1) * 100);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SelectionField
        label={t('touchpad.sensitivity')}
        value={pointerSensitivity}
        onChange={onChangePointerSensitivity}
        options={[
          { value: 'low', label: t('touchpad.sensitivityLow') },
          { value: 'medium', label: t('touchpad.sensitivityMedium') },
          { value: 'high', label: t('touchpad.sensitivityHigh') },
          { value: 'custom', label: t('touchpad.sensitivityCustom') },
        ]}
      />

      <ProgressBar progress={pointerPercent} showPercent={false} />

      {pointerSensitivity === 'custom' ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: theme.spacing.sm,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.elevated,
          }}
        >
          <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
            {`${t('touchpad.customMultiplier')}: ${customSensitivity.toFixed(1)}x`}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton
              size={40}
              icon={<Minus size={16} color={theme.colors.mainText} />}
              onPress={() => onChangeCustomSensitivity(customSensitivity - 0.1)}
              accessibilityLabel="Decrease sensitivity"
            />
            <IconButton
              size={40}
              icon={<Plus size={16} color={theme.colors.mainText} />}
              onPress={() => onChangeCustomSensitivity(customSensitivity + 0.1)}
              accessibilityLabel="Increase sensitivity"
            />
          </View>
        </View>
      ) : null}

      <SelectionField
        label={t('touchpad.scrollSensitivity')}
        value={scrollSensitivity}
        onChange={onChangeScrollSensitivity}
        options={[
          { value: 'low', label: t('touchpad.sensitivityLow') },
          { value: 'medium', label: t('touchpad.sensitivityMedium') },
          { value: 'high', label: t('touchpad.sensitivityHigh') },
        ]}
      />
    </View>
  );
}
