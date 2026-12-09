import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { Modal } from './Modal';
import { SecondaryButton } from '../buttons/SecondaryButton';
import { PrimaryButton } from '../buttons/PrimaryButton';
import { DangerButton } from '../buttons/DangerButton';

export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  onConfirm,
  onCancel,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <Modal
      visible={visible}
      onClose={onCancel}
      title={title}
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
          <SecondaryButton label={cancelLabel || t('common.cancel')} onPress={onCancel} size="sm" />
          {destructive ? (
            <DangerButton label={confirmLabel || t('common.confirm')} onPress={onConfirm} size="sm" />
          ) : (
            <PrimaryButton label={confirmLabel || t('common.confirm')} onPress={onConfirm} size="sm" />
          )}
        </View>
      }
    >
      <Text style={[theme.typography.body, { color: theme.colors.secondaryText }]}>
        {message}
      </Text>
    </Modal>
  );
}
