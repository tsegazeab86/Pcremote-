import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CONNECTION_STATUS,
  MACRO_ICONS,
  MAX_MACRO_ACTIONS,
} from '@pc-remote-connect/shared';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Play,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConnectionBadge,
  DangerButton,
  EmptyState,
  Modal,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  SectionHeader,
  SelectionField,
  StandardCard,
  TextInputField,
  Toast,
  Toggle,
} from '../../../components';
import { MacroStepEditorModal } from '../components/MacroStepEditorModal';
import { reorderMacroStepsList, validateMacroWorkflow } from '../services/MacroValidator';
import { createMacroId } from '../services/_macroHelpers';
import { useMacroStore } from '../store/MacroStore';

export function MacroBuilderScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams();
  const editingId = typeof params.id === 'string' ? params.id : null;

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const pcInfo = useConnectionStore((s) => s.pcInfo);
  const recentConnections = useConnectionStore((s) => s.recentConnections);

  const macros = useMacroStore((s) => s.macros);
  const settings = useMacroStore((s) => s.settings);
  const initialized = useMacroStore((s) => s.initialized);
  const initialize = useMacroStore((s) => s.initialize);
  const saveMacro = useMacroStore((s) => s.saveMacro);
  const testAction = useMacroStore((s) => s.testAction);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('zap');
  const [targetPcDeviceId, setTargetPcDeviceId] = useState('any');
  const [enabled, setEnabled] = useState(true);
  const [confirmBeforeRun, setConfirmBeforeRun] = useState(true);
  const [actions, setActions] = useState([]);
  const [existingMeta, setExistingMeta] = useState(null);

  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [editingStepIndex, setEditingStepIndex] = useState(-1);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastType, setToastType] = useState('success');
  const [formErrorKey, setFormErrorKey] = useState(null);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (!editingId) {
      setConfirmBeforeRun(Boolean(settings.confirmBeforeRun));
      return;
    }
    const found = macros.find((m) => m.id === editingId);
    if (found) {
      setExistingMeta(found);
      setName(found.name);
      setDescription(found.description || '');
      setIcon(found.icon || 'zap');
      setTargetPcDeviceId(found.targetPcDeviceId || 'any');
      setEnabled(found.enabled !== false);
      setConfirmBeforeRun(Boolean(found.confirmBeforeRun));
      setActions([...(found.actions || [])]);
    }
  }, [editingId, macros, settings.confirmBeforeRun]);

  const pcOptions = useMemo(() => {
    const list = [{ value: 'any', label: t('macros.targetAnyPc') }];
    const seen = new Set(['any']);
    if (pcInfo?.deviceId && !seen.has(pcInfo.deviceId)) {
      seen.add(pcInfo.deviceId);
      list.push({ value: pcInfo.deviceId, label: pcInfo.deviceName || pcInfo.deviceId });
    }
    for (const pc of recentConnections || []) {
      if (pc?.deviceId && !seen.has(pc.deviceId)) {
        seen.add(pc.deviceId);
        list.push({ value: pc.deviceId, label: pc.deviceName || pc.deviceId });
      }
    }
    return list;
  }, [pcInfo, recentConnections, t]);

  const resolvedTargetName = useMemo(() => {
    if (targetPcDeviceId === 'any') return null;
    const match = pcOptions.find((o) => o.value === targetPcDeviceId);
    return match?.label || targetPcDeviceId;
  }, [pcOptions, targetPcDeviceId]);

  const handleSaveStep = (step) => {
    setStepModalOpen(false);
    if (editingStepIndex >= 0) {
      setActions((prev) => prev.map((item, idx) => (idx === editingStepIndex ? step : item)));
    } else {
      setActions((prev) => [...prev, step].slice(0, MAX_MACRO_ACTIONS));
    }
    setEditingStepIndex(-1);
    setFormErrorKey(null);
  };

  const handleTestStep = async (step) => {
    const res = await testAction(step, {
      targetPcDeviceId,
      onNavigate: (route) => router.push(route),
    });
    if (res?.ok) {
      setToastType('success');
      setToastMsg(t('macros.builder.testStepSuccess'));
    } else {
      setToastType('warning');
      setToastMsg(t(res?.errorMessageKey || res?.messageKey || 'macros.errors.stepFailed'));
    }
  };

  const handleSaveWorkflow = async () => {
    const now = new Date().toISOString();
    const candidate = {
      id: existingMeta?.id || createMacroId('macro'),
      name: name.trim(),
      description: description.trim(),
      icon,
      isPreset: Boolean(existingMeta?.isPreset),
      presetId: existingMeta?.presetId || null,
      targetPcDeviceId,
      targetPcName: resolvedTargetName,
      enabled,
      confirmBeforeRun,
      createdAt: existingMeta?.createdAt || now,
      updatedAt: now,
      actions,
    };

    const validation = validateMacroWorkflow(candidate);
    if (!validation.ok) {
      setFormErrorKey(validation.messageKey || 'macros.errors.invalidMacro');
      return;
    }

    const res = await saveMacro(validation.macro);
    if (res.ok) {
      router.back();
    } else {
      setFormErrorKey(res.messageKey || 'macros.errors.invalidMacro');
    }
  };

  return (
    <ScreenContainer>
      <Toast
        visible={Boolean(toastMsg)}
        message={toastMsg}
        type={toastType}
        onDismiss={() => setToastMsg('')}
      />

      <AppHeader
        showBack
        title={editingId ? t('macros.builder.editTitle') : t('macros.builder.createTitle')}
        subtitle={t('macros.builder.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <StandardCard style={{ gap: 12 }}>
        <TextInputField
          label={t('macros.builder.nameLabel')}
          value={name}
          onChangeText={(v) => {
            setName(v);
            setFormErrorKey(null);
          }}
          placeholder={t('macros.builder.namePlaceholder')}
        />
        <TextInputField
          label={t('macros.builder.descLabel')}
          value={description}
          onChangeText={setDescription}
          placeholder={t('macros.builder.descPlaceholder')}
          multiline
        />
        <SelectionField
          label={t('macros.builder.iconLabel')}
          value={icon}
          onChange={setIcon}
          options={MACRO_ICONS.map((ic) => ({ value: ic, label: ic }))}
        />
        <SelectionField
          label={t('macros.targetPcLabel')}
          value={targetPcDeviceId}
          onChange={setTargetPcDeviceId}
          options={pcOptions}
        />
        <Toggle
          title={t('macros.builder.macroEnabledLabel')}
          value={enabled}
          onValueChange={setEnabled}
        />
        <Toggle
          title={t('macros.builder.confirmBeforeRunLabel')}
          description={t('macros.builder.confirmBeforeRunDesc')}
          value={confirmBeforeRun}
          onValueChange={setConfirmBeforeRun}
        />
      </StandardCard>

      <SectionHeader
        title={`${t('macros.builder.stepsTitle')} (${actions.length}/${MAX_MACRO_ACTIONS})`}
        subtitle={t('macros.builder.stepsSubtitle')}
      />

      <OutlineButton
        size="sm"
        disabled={actions.length >= MAX_MACRO_ACTIONS}
        icon={<Plus size={16} color={theme.colors.primary} />}
        label={t('macros.builder.addStepBtn')}
        onPress={() => {
          setEditingStepIndex(-1);
          setStepModalOpen(true);
        }}
      />

      {actions.length === 0 ? (
        <EmptyState
          title={t('macros.builder.noStepsTitle')}
          description={t('macros.builder.noStepsDesc')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {actions.map((step, index) => (
            <StandardCard key={step.id || index} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={[theme.typography.h3, { color: theme.colors.mainText, flex: 1 }]} numberOfLines={1}>
                  {index + 1}. {step.label || t(`macros.categories.${step.category}`)}
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.primary }]}>
                  {t(`macros.categories.${step.category}`)}
                </Text>
              </View>

              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {step.delayMs > 0 ? `${t('macros.builder.delayWord')}: ${step.delayMs} ms` : t('macros.builder.noDelay')} •{' '}
                {step.enabled === false ? t('common.disabled') : t('common.enabled')}
              </Text>

              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <OutlineButton
                  size="sm"
                  disabled={index === 0}
                  icon={<ArrowUp size={14} color={theme.colors.mainText} />}
                  label=""
                  onPress={() => setActions((prev) => reorderMacroStepsList(prev, index, index - 1))}
                />
                <OutlineButton
                  size="sm"
                  disabled={index === actions.length - 1}
                  icon={<ArrowDown size={14} color={theme.colors.mainText} />}
                  label=""
                  onPress={() => setActions((prev) => reorderMacroStepsList(prev, index, index + 1))}
                />
                <OutlineButton
                  size="sm"
                  label={t('macros.builder.editStepBtn')}
                  onPress={() => {
                    setEditingStepIndex(index);
                    setStepModalOpen(true);
                  }}
                />
                <OutlineButton
                  size="sm"
                  icon={<Play size={14} color={theme.colors.primary} />}
                  label={t('macros.builder.testStepBtn')}
                  onPress={() => handleTestStep(step)}
                />
                <DangerButton
                  size="sm"
                  icon={<Trash2 size={14} color="#FFFFFF" />}
                  label=""
                  onPress={() =>
                    setActions((prev) => prev.filter((_, idx) => idx !== index))
                  }
                />
              </View>
            </StandardCard>
          ))}
        </View>
      )}

      {formErrorKey ? (
        <Text style={[theme.typography.bodySmall, { color: theme.colors.error }]}>
          {t(formErrorKey)}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <OutlineButton
          style={{ flex: 1 }}
          size="sm"
          icon={<Eye size={15} color={theme.colors.primary} />}
          label={t('macros.builder.previewBtn')}
          onPress={() => setPreviewOpen(true)}
        />
        <SecondaryButton
          style={{ flex: 1 }}
          size="sm"
          label={t('common.cancel')}
          onPress={() => router.back()}
        />
      </View>

      <PrimaryButton
        label={t('macros.builder.saveMacroBtn')}
        onPress={handleSaveWorkflow}
      />

      <MacroStepEditorModal
        visible={stepModalOpen}
        initialStep={editingStepIndex >= 0 ? actions[editingStepIndex] : null}
        defaultDelayMs={settings.defaultStepDelayMs}
        onCancel={() => {
          setStepModalOpen(false);
          setEditingStepIndex(-1);
        }}
        onSave={handleSaveStep}
      />

      <Modal
        visible={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={t('macros.builder.previewTitle')}
        footer={<PrimaryButton label={t('common.close')} onPress={() => setPreviewOpen(false)} />}
      >
        <View style={{ gap: 8 }}>
          <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
            {name || t('macros.builder.untitledMacro')}
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {t('macros.targetPcLabel')}: {resolvedTargetName || t('macros.targetAnyPc')}
          </Text>
          <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 6 }}>
            {actions.map((s, idx) => (
              <Text key={s.id || idx} style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
                {idx + 1}. {s.label || t(`macros.categories.${s.category}`)} ({s.delayMs} ms)
              </Text>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
  );
}
