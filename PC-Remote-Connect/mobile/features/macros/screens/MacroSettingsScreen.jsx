import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Copy, FileUp, RotateCcw, Share2, ShieldCheck } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  AppHeader,
  ConfirmationDialog,
  Divider,
  GlassCard,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  SelectionField,
  StandardCard,
  TextInputField,
  Toast,
  Toggle,
} from '../../../components';
import { useMacroStore } from '../store/MacroStore';

export function MacroSettingsScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const settings = useMacroStore((s) => s.settings);
  const initialized = useMacroStore((s) => s.initialized);
  const initialize = useMacroStore((s) => s.initialize);
  const updateSettings = useMacroStore((s) => s.updateSettings);
  const resetPresets = useMacroStore((s) => s.resetPresets);
  const copyExportBundle = useMacroStore((s) => s.copyExportBundle);
  const exportBundleToFile = useMacroStore((s) => s.exportBundleToFile);
  const pickImportFile = useMacroStore((s) => s.pickImportFile);
  const previewImportJson = useMacroStore((s) => s.previewImportJson);
  const commitImportMacros = useMacroStore((s) => s.commitImportMacros);

  const [importJsonText, setImportJsonText] = useState('');
  const [importPreview, setImportPreview] = useState(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState('rename_copy');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastType, setToastType] = useState('success');

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  const showToast = (msg, type = 'success') => {
    setToastType(type);
    setToastMsg(msg);
  };

  const handleValidateImport = (text = importJsonText) => {
    const res = previewImportJson(text);
    setImportPreview(res);
    if (!res.ok) {
      showToast(t(res.messageKey || 'macros.errors.importInvalidSchema'), 'error');
    }
  };

  const handlePickFile = async () => {
    const picked = await pickImportFile();
    if (picked.cancelled) return;
    if (!picked.ok) {
      showToast(t(picked.messageKey || 'macros.errors.filePickerUnavailable'), 'warning');
      return;
    }
    setImportJsonText(picked.jsonText);
    handleValidateImport(picked.jsonText);
  };

  const handleCommitImport = async () => {
    if (!importPreview?.ok) return;
    const res = await commitImportMacros(importPreview.macros, duplicateStrategy);
    setImportPreview(null);
    setImportJsonText('');
    showToast(`${t('macros.settings.importedToast')} (${res.importedCount})`);
  };

  const handleCopyAll = async () => {
    const res = await copyExportBundle();
    if (res.ok) {
      showToast(t('macros.settings.exportCopiedToast'));
    } else {
      showToast(t('settings.clipboardUnavailableToast'), 'warning');
    }
  };

  const handleShareAll = async () => {
    const res = await exportBundleToFile();
    if (res.ok) {
      showToast(t('macros.settings.exportFileToast'));
    } else {
      showToast(t('settings.clipboardUnavailableToast'), 'warning');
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
        title={t('macros.settings.title')}
        subtitle={t('macros.settings.subtitle')}
        showStatus={false}
      />

      <SectionHeader title={t('macros.settings.safetySection')} />
      <StandardCard style={{ gap: 10 }}>
        <Toggle
          title={t('macros.settings.confirmBeforeRunTitle')}
          description={t('macros.settings.confirmBeforeRunDesc')}
          value={settings.confirmBeforeRun}
          onValueChange={(v) => updateSettings({ confirmBeforeRun: v })}
        />
        <Divider />
        <Toggle
          title={t('macros.settings.confirmSensitiveOnlyTitle')}
          description={t('macros.settings.confirmSensitiveOnlyDesc')}
          value={settings.confirmSensitiveOnly}
          onValueChange={(v) => updateSettings({ confirmSensitiveOnly: v })}
        />
        <Divider />
        <SelectionField
          label={t('macros.settings.defaultDelayLabel')}
          value={settings.defaultStepDelayMs}
          onChange={(val) => updateSettings({ defaultStepDelayMs: val })}
          options={[
            { value: 0, label: '0 ms' },
            { value: 150, label: '150 ms' },
            { value: 250, label: '250 ms' },
            { value: 500, label: '500 ms' },
            { value: 1000, label: '1000 ms' },
          ]}
        />
        <SelectionField
          label={t('macros.settings.stepTimeoutLabel')}
          value={settings.stepTimeoutMs}
          onChange={(val) => updateSettings({ stepTimeoutMs: val })}
          options={[
            { value: 4000, label: '4 s' },
            { value: 8000, label: '8 s' },
            { value: 12000, label: '12 s' },
            { value: 20000, label: '20 s' },
          ]}
        />
      </StandardCard>

      <SectionHeader title={t('macros.settings.exportSection')} />
      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.success} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('macros.settings.exportSecurityNote')}
          </Text>
        </View>
      </GlassCard>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <OutlineButton
          style={{ flex: 1 }}
          size="sm"
          icon={<Copy size={15} color={theme.colors.primary} />}
          label={t('macros.settings.copyJsonBtn')}
          onPress={handleCopyAll}
        />
        <OutlineButton
          style={{ flex: 1 }}
          size="sm"
          icon={<Share2 size={15} color={theme.colors.secondary} />}
          label={t('macros.settings.shareFileBtn')}
          onPress={handleShareAll}
        />
      </View>

      <SectionHeader title={t('macros.settings.importSection')} />
      <StandardCard style={{ gap: 10 }}>
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
          {t('macros.settings.importSafetyNotice')}
        </Text>

        <OutlineButton
          size="sm"
          icon={<FileUp size={15} color={theme.colors.primary} />}
          label={t('macros.settings.pickFileBtn')}
          onPress={handlePickFile}
        />

        <TextInputField
          label={t('macros.settings.pasteJsonLabel')}
          value={importJsonText}
          onChangeText={(txt) => {
            setImportJsonText(txt);
            setImportPreview(null);
          }}
          placeholder='{"schemaVersion":1,"macros":[...]}'
          multiline
          autoCapitalize="none"
        />

        <PrimaryButton
          size="sm"
          label={t('macros.settings.validateImportBtn')}
          disabled={!importJsonText.trim()}
          onPress={() => handleValidateImport(importJsonText)}
        />

        {importPreview?.ok ? (
          <View
            style={{
              padding: 10,
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderColor: theme.colors.success,
              backgroundColor: theme.colors.elevated,
              gap: 8,
            }}
          >
            <Text style={[theme.typography.bodySmall, { color: theme.colors.success, fontWeight: '700' }]}>
              {t('macros.settings.importReadyLabel')}: {importPreview.macros.length}
            </Text>

            {importPreview.conflicts.length > 0 ? (
              <SelectionField
                label={t('macros.settings.duplicatePolicyLabel')}
                value={duplicateStrategy}
                onChange={setDuplicateStrategy}
                options={[
                  { value: 'rename_copy', label: t('macros.settings.policyRenameCopy') },
                  { value: 'skip', label: t('macros.settings.policySkip') },
                ]}
              />
            ) : null}

            <PrimaryButton
              size="sm"
              label={t('macros.settings.commitImportBtn')}
              onPress={handleCommitImport}
            />
          </View>
        ) : null}
      </StandardCard>

      <OutlineButton
        size="sm"
        icon={<RotateCcw size={15} color={theme.colors.warning} />}
        label={t('macros.settings.resetPresetsBtn')}
        onPress={() => setConfirmResetOpen(true)}
      />

      <ConfirmationDialog
        visible={confirmResetOpen}
        title={t('macros.settings.resetPresetsBtn')}
        message={t('macros.settings.resetPresetsConfirmMsg')}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={async () => {
          setConfirmResetOpen(false);
          await resetPresets();
          showToast(t('macros.settings.presetsRestoredToast'));
        }}
      />
    </ScreenContainer>
  );
}
