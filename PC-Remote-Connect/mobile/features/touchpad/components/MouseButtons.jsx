import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { SecondaryButton, OutlineButton } from '../../../components';

export function MouseButtons({
  mode,
  onLeftClick,
  onRightClick,
  onMiddleClick,
  onDoubleClick,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <SecondaryButton
          style={{ flex: 1 }}
          label={t('touchpad.leftClick')}
          onPress={onLeftClick}
          accessibilityLabel={t('touchpad.leftClick')}
        />
        {mode === 'advanced' ? (
          <SecondaryButton
            style={{ flex: 0.85 }}
            label={t('touchpad.middleClick')}
            onPress={onMiddleClick}
            accessibilityLabel={t('touchpad.middleClick')}
          />
        ) : null}
        <SecondaryButton
          style={{ flex: 1 }}
          label={t('touchpad.rightClick')}
          onPress={onRightClick}
          accessibilityLabel={t('touchpad.rightClick')}
        />
      </View>

      {mode === 'advanced' ? (
        <OutlineButton
          size="sm"
          label={t('touchpad.doubleClick')}
          onPress={onDoubleClick}
          accessibilityLabel={t('touchpad.doubleClick')}
        />
      ) : null}
    </View>
  );
}
