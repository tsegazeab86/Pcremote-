import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { isMacroActionSensitive } from '@pc-remote-connect/shared';
import { ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { Modal, PrimaryButton, SecondaryButton } from '../../../components';

export function MacroConfirmModal({
  visible,
  macro,
  activePcName,
  onConfirm,
  onCancel,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  if (!macro) return null;

  const enabledSteps = (macro.actions || []).filter((s) => s.enabled !== false);
  const hasSensitive = enabledSteps.some((s) => isMacroActionSensitive(s));

  const targetDisplay =
    macro.targetPcDeviceId === 'any'
      ? activePcName
        ? `${t('macros.targetAnyPc')} (${activePcName})`
        : t('macros.targetAnyPc')
      : macro.targetPcName || macro.targetPcDeviceId;

  return (
    <Modal
      visible={visible}
      onClose={onCancel}
      title={t('macros.confirmation.title')}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SecondaryButton
            style={{ flex: 1 }}
            size="sm"
            label={t('common.cancel')}
            onPress={onCancel}
          />
          <PrimaryButton
            style={{ flex: 1 }}
            size="sm"
            label={t('macros.confirmation.runNow')}
            onPress={onConfirm}
          />
        </View>
      }
    >
      <View style={{ gap: 10 }}>
        <View
          style={{
            padding: 10,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.elevated,
            gap: 4,
          }}
        >
          <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
            {macro.name}
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {t('macros.targetPcLabel')}: {targetDisplay}
          </Text>
        </View>

        {hasSensitive ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={16} color={theme.colors.warning} />
            <Text style={[theme.typography.caption, { color: theme.colors.warning, flex: 1 }]}>
              {t('macros.confirmation.sensitiveNotice')}
            </Text>
          </View>
        ) : null}

        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, fontWeight: '600' }]}>
          {t('macros.confirmation.plannedSteps')} ({enabledSteps.length})
        </Text>

        <ScrollView style={{ maxHeight: 190 }} contentContainerStyle={{ gap: 6 }}>
          {enabledSteps.map((step, idx) => (
            <View
              key={step.id || idx}
              style={{
                padding: 8,
                borderRadius: theme.radius.sm,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.background,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, flex: 1 }]} numberOfLines={1}>
                {idx + 1}. {step.label || t(`macros.categories.${step.category}`)}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.mutedText }]}>
                {step.delayMs > 0 ? `+${step.delayMs}ms` : ''}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}
