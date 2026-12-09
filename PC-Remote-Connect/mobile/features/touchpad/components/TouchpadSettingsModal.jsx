import React from 'react';
import { ScrollView, View } from 'react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  Modal,
  SelectionField,
  Toggle,
  Divider,
  OutlineButton,
  PrimaryButton,
} from '../../../components';
import { SensitivityControl } from './SensitivityControl';

export function TouchpadSettingsModal({
  visible,
  onClose,
  store,
  onReset,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={t('touchpad.settingsTitle')}
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
          <OutlineButton
            size="sm"
            label={t('touchpad.resetSettings')}
            onPress={onReset}
          />
          <PrimaryButton size="sm" label={t('common.close')} onPress={onClose} />
        </View>
      }
    >
      <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
        <View style={{ gap: theme.spacing.md }}>
          <SelectionField
            label={t('touchpad.title')}
            value={store.mode}
            onChange={store.setMode}
            options={[
              { value: 'basic', label: t('touchpad.modeBasic') },
              { value: 'advanced', label: t('touchpad.modeAdvanced') },
            ]}
          />

          <SensitivityControl
            pointerSensitivity={store.pointerSensitivity}
            customSensitivity={store.customSensitivity}
            scrollSensitivity={store.scrollSensitivity}
            onChangePointerSensitivity={store.setPointerSensitivity}
            onChangeCustomSensitivity={store.setCustomSensitivity}
            onChangeScrollSensitivity={store.setScrollSensitivity}
          />

          <Divider />

          <Toggle
            title={t('touchpad.pointerAcceleration')}
            description={t('touchpad.pointerAccelerationDesc')}
            value={store.pointerAcceleration}
            onValueChange={store.setPointerAcceleration}
          />

          <Toggle
            title={t('touchpad.hapticFeedback')}
            value={store.hapticFeedback}
            onValueChange={store.setHapticFeedback}
          />

          <Toggle
            title={t('touchpad.doubleTapGesture')}
            value={store.doubleTapEnabled}
            onValueChange={store.setDoubleTapEnabled}
          />

          <Toggle
            title={t('touchpad.twoFingerScrollGesture')}
            value={store.twoFingerScrollEnabled}
            onValueChange={store.setTwoFingerScrollEnabled}
          />

          <Toggle
            title={t('touchpad.twoFingerRightClickGesture')}
            value={store.twoFingerRightClickEnabled}
            onValueChange={store.setTwoFingerRightClickEnabled}
          />
        </View>
      </ScrollView>
    </Modal>
  );
}
