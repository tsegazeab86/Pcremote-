import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CONNECTION_STATUS,
  MACRO_EXECUTION_STATES,
  isMacroActionSensitive,
} from '@pc-remote-connect/shared';
import { Copy, Edit3, Play, Share2, ShieldAlert, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConfirmationDialog,
  ConnectionBadge,
  DangerButton,
  EmptyState,
  Modal,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  StandardCard,
  Toast,
} from '../../../components';
import { MacroIconBadge } from '../components/MacroIconBadge';
import { MacroExecutionBanner } from '../components/MacroExecutionBanner';
import { MacroConfirmModal } from '../components/MacroConfirmModal';
import { useMacroStore } from '../store/MacroStore';

export function MacroDetailsScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams();
  const macroId = typeof params.id === 'string' ? params.id : '';

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const pcInfo = useConnectionStore((s) => s.pcInfo);

  const macros = useMacroStore((s) => s.macros);
  const initialized = useMacroStore((s) => s.initialized);
  const execution = useMacroStore((s) => s.execution);
  const initialize = useMacroStore((s) => s.initialize);
  const runMacro = useMacroStore((s) => s.runMacro);
  const duplicateMacro = useMacroStore((s) => s.duplicateMacro);
  const deleteMacro = useMacroStore((s) => s.deleteMacro);
  const exportMacros = useMacroStore((s) => s.exportMacros);
  const copyExportBundle = useMacroStore((s) => s.copyExportBundle);
  const pauseExecution = useMacroStore((s) => s.pauseExecution);
  const resumeExecution = useMacroStore((s) => s.resumeExecution);
  const stopExecution = useMacroStore((s) => s.stopExecution);
  const clearExecutionFeedback = useMacroStore((s) => s.clearExecutionFeedback);

  const [confirmRunOpen, setConfirmRunOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  const macro = useMemo(() => macros.find((m) => m.id === macroId), [macros, macroId]);
  const exportJson = useMemo(() => (macro ? exportMacros([macro.id]) : ''), [macro, exportMacros]);

  if (!macro) {
    return (
      <ScreenContainer>
        <AppHeader showBack title={t('macros.details.title')} showStatus={false} />
        <EmptyState
          title={t('macros.errors.notFound')}
          description={t('macros.emptyCustomDesc')}
        />
      </ScreenContainer>
    );
  }

  const isRunning =
    execution.status === MACRO_EXECUTION_STATES.RUNNING ||
    execution.status === MACRO_EXECUTION_STATES.PAUSED;

  const targetDisplay =
    macro.targetPcDeviceId === 'any'
      ? t('macros.targetAnyPc')
      : macro.targetPcName || macro.targetPcDeviceId;

  const handleRun = async (confirmed = false) => {
    const res = await runMacro(macro.id, {
      confirmed,
      onNavigate: (route) => router.push(route),
    });
    if (res?.requiresConfirmation) {
      setConfirmRunOpen(true);
      return;
    }
    if (!res?.ok && (res?.errorMessageKey || res?.messageKey)) {
      setToastMsg(t(res.errorMessageKey || res.messageKey));
    }
  };

  const handleDuplicate = async () => {
    const res = await duplicateMacro(macro.id);
    if (res.ok && res.macro) {
      setToastMsg(t('macros.details.duplicatedToast'));
      router.replace(`/more/macros/${res.macro.id}`);
    }
  };

  const handleCopyExport = async () => {
    const res = await copyExportBundle([macro.id]);
    if (res.ok) {
      setToastMsg(t('macros.settings.exportCopiedToast'));
    } else {
      setToastMsg(t('settings.clipboardUnavailableToast'));
    }
  };

  const handleDelete = async () => {
    setConfirmDeleteOpen(false);
    await deleteMacro(macro.id);
    router.back();
  };

  return (
    <ScreenContainer>
      <Toast visible={Boolean(toastMsg)} message={toastMsg} onDismiss={() => setToastMsg('')} />

      <AppHeader
        showBack
        title={macro.name}
        subtitle={targetDisplay}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <MacroExecutionBanner
        execution={execution}
        onPause={pauseExecution}
        onResume={resumeExecution}
        onStop={stopExecution}
        onDismiss={clearExecutionFeedback}
      />

      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <MacroIconBadge
            icon={macro.icon}
            color={macro.isPreset ? theme.colors.secondary : theme.colors.primary}
            size={24}
            boxSize={50}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[theme.typography.h2, { color: theme.colors.mainText }]}>
              {macro.name}
            </Text>
            {macro.description ? (
              <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
                {macro.description}
              </Text>
            ) : null}
          </View>
        </View>

        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
          {t('macros.targetPcLabel')}: {targetDisplay} • {t('macros.builder.confirmBeforeRunLabel')}:{' '}
          {macro.confirmBeforeRun ? t('common.enabled') : t('common.disabled')}
        </Text>

        <PrimaryButton
          disabled={isRunning || macro.enabled === false || connectionStatus === CONNECTION_STATUS.CONNECTING}
          icon={<Play size={16} color="#061224" />}
          label={t('macros.runBtn')}
          onPress={() => handleRun(false)}
        />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <OutlineButton
            style={{ flex: 1 }}
            size="sm"
            icon={<Edit3 size={15} color={theme.colors.primary} />}
            label={t('macros.details.editBtn')}
            onPress={() => router.push(`/more/macros/builder?id=${macro.id}`)}
          />
          <OutlineButton
            style={{ flex: 1 }}
            size="sm"
            icon={<Copy size={15} color={theme.colors.mainText} />}
            label={t('macros.details.duplicateBtn')}
            onPress={handleDuplicate}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <OutlineButton
            style={{ flex: 1 }}
            size="sm"
            icon={<Share2 size={15} color={theme.colors.secondary} />}
            label={t('macros.details.exportBtn')}
            onPress={() => setExportModalOpen(true)}
          />
          <DangerButton
            style={{ flex: 1 }}
            size="sm"
            icon={<Trash2 size={15} color="#FFFFFF" />}
            label={t('common.delete')}
            onPress={() => setConfirmDeleteOpen(true)}
          />
        </View>
      </StandardCard>

      <SectionHeader
        title={`${t('macros.details.stepsTitle')} (${macro.actions.length})`}
        subtitle={t('macros.details.stepsSubtitle')}
      />

      <View style={{ gap: 8 }}>
        {macro.actions.map((step, idx) => {
          const sensitive = isMacroActionSensitive(step);
          return (
            <StandardCard key={step.id || idx} style={{ gap: 4, opacity: step.enabled === false ? 0.55 : 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={[theme.typography.h3, { color: theme.colors.mainText, flex: 1 }]}>
                  {idx + 1}. {step.label || t(`macros.categories.${step.category}`)}
                </Text>
                {sensitive ? <ShieldAlert size={15} color={theme.colors.warning} /> : null}
              </View>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t(`macros.categories.${step.category}`)} • {step.delayMs > 0 ? `${step.delayMs} ms` : t('macros.builder.noDelay')}
              </Text>
            </StandardCard>
          );
        })}
      </View>

      <MacroConfirmModal
        visible={confirmRunOpen}
        macro={macro}
        activePcName={pcInfo?.deviceName || null}
        onCancel={() => setConfirmRunOpen(false)}
        onConfirm={() => {
          setConfirmRunOpen(false);
          handleRun(true);
        }}
      />

      <ConfirmationDialog
        visible={confirmDeleteOpen}
        title={t('macros.details.deleteConfirmTitle')}
        message={t('macros.details.deleteConfirmMsg')}
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
      />

      <Modal
        visible={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title={t('macros.details.exportBtn')}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <OutlineButton style={{ flex: 1 }} size="sm" label={t('common.close')} onPress={() => setExportModalOpen(false)} />
            <PrimaryButton style={{ flex: 1 }} size="sm" label={t('macros.settings.copyJsonBtn')} onPress={handleCopyExport} />
          </View>
        }
      >
        <View style={{ gap: 8 }}>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {t('macros.settings.exportSecurityNote')}
          </Text>
          <ScrollView
            style={{
              maxHeight: 220,
              backgroundColor: theme.colors.background,
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderColor: theme.colors.border,
              padding: 10,
            }}
          >
            <Text style={[theme.typography.caption, { color: theme.colors.mainText }]}>
              {exportJson}
            </Text>
          </ScrollView>
        </View>
      </Modal>
    </ScreenContainer>
  );
}
