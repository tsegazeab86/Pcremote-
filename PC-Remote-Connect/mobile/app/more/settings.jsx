import React, { useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import {
  Palette,
  Languages,
  Vibrate,
  Sparkles,
  ShieldCheck,
  Layers,
  Info,
  Bug,
  Copy,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '../../hooks/useTheme';
import { useTranslation } from '../../hooks/useTranslation';
import { usePreferencesStore } from '../../store/usePreferencesStore';
import { useConnectionStore } from '../../store/connectionStore';
import {
  checkOptionalReleaseManifest,
  evaluateRuntimeCompatibility,
} from '../../services/diagnostics/UpdateCompatibilityService';
import { diagnosticService } from '../../services/diagnostics/DiagnosticService';
import {
  ScreenContainer,
  AppHeader,
  SectionHeader,
  StandardCard,
  GlassCard,
  SelectionField,
  TextInputField,
  Toggle,
  Divider,
  PrimaryButton,
  SecondaryButton,
  OutlineButton,
  GradientButton,
  ConnectionBadge,
  Modal,
  BottomSheet,
  ConfirmationDialog,
  Toast,
} from '../../components';

export default function SettingsScreen() {
  const { theme, themePreference, setThemePreference } = useTheme();
  const { language, setLanguage, t } = useTranslation();

  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);
  const setHapticsEnabled = usePreferencesStore((s) => s.setHapticsEnabled);
  const animationsEnabled = usePreferencesStore((s) => s.animationsEnabled);
  const setAnimationsEnabled = usePreferencesStore((s) => s.setAnimationsEnabled);

  const pcInfo = useConnectionStore((s) => s.pcInfo);
  const activeTransport = useConnectionStore((s) => s.activeTransport);
  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const bluetoothCapabilities = useConnectionStore((s) => s.bluetoothCapabilities);
  const lastCompatibility = useConnectionStore((s) => s.lastCompatibility);
  const lastError = useConnectionStore((s) => s.lastError);

  const [modalOpen, setModalOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [reproSteps, setReproSteps] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [toastType, setToastType] = useState('success');

  const runtimeCompat = useMemo(
    () =>
      evaluateRuntimeCompatibility({
        platformOS: Platform.OS,
        platformVersion: Platform.Version,
        pcInfo,
        lastCompatibility,
      }),
    [pcInfo, lastCompatibility]
  );

  const bugReportPreview = useMemo(() => {
    if (!bugModalOpen) return '';
    const report = diagnosticService.buildSanitizedBugReport({
      pcInfo,
      activeTransport,
      connectionStatus,
      lastError,
      bluetoothCapabilities,
      reproductionSteps: reproSteps,
      platformOS: Platform.OS,
      platformVersion: Platform.Version,
    });
    return diagnosticService.formatBugReportText(report);
  }, [
    bugModalOpen,
    pcInfo,
    activeTransport,
    connectionStatus,
    lastError,
    bluetoothCapabilities,
    reproSteps,
  ]);

  const showToast = (msg, type = 'success') => {
    setToastType(type);
    setToastMsg(msg);
  };

  const handleThemeChange = (nextTheme) => {
    setThemePreference(nextTheme);
    showToast(t('settings.toastMessage'));
  };

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    showToast(nextLang === 'am' ? 'ምርጫዎች በአካባቢው ተቀምጠዋል።' : 'Preferences saved locally.');
  };

  const handleCheckUpdates = async () => {
    const manifestUrl = process.env.EXPO_PUBLIC_RELEASE_MANIFEST_URL || '';
    const result = await checkOptionalReleaseManifest({ manifestUrl });
    setUpdateInfo(result);
    setUpdateModalOpen(true);
  };

  const handleCopyBugReport = async () => {
    const copyRes = await diagnosticService.copyBugReportToClipboard(bugReportPreview);
    if (copyRes.ok) {
      showToast(t('settings.reportCopiedToast'));
    } else {
      showToast(t('settings.clipboardUnavailableToast'), 'warning');
    }
  };

  const handleClearDiagnostics = () => {
    diagnosticService.clearEvents();
    showToast(t('settings.logsClearedToast'));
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
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
        showBack
        showStatus={false}
      />

      <SectionHeader title={t('settings.appearanceSection')} />
      <StandardCard>
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Palette size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600' }]}>
              {t('settings.themeLabel')}
            </Text>
          </View>
          <SelectionField
            value={themePreference}
            onChange={handleThemeChange}
            options={[
              { value: 'dark', label: t('settings.themeDark') },
              { value: 'light', label: t('settings.themeLight') },
              { value: 'system', label: t('settings.themeSystem') },
            ]}
          />
        </View>
      </StandardCard>

      <SectionHeader title={t('settings.languageSection')} />
      <StandardCard>
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Languages size={18} color={theme.colors.secondary} />
            <Text style={[theme.typography.body, { color: theme.colors.mainText, fontWeight: '600' }]}>
              {t('settings.languageLabel')}
            </Text>
          </View>
          <SelectionField
            value={language}
            onChange={handleLanguageChange}
            options={[
              { value: 'en', label: t('settings.languageEnglish') },
              { value: 'am', label: t('settings.languageAmharic') },
              { value: 'es', label: t('settings.languageSpanish') },
              { value: 'fr', label: t('settings.languageFrench') },
              { value: 'de', label: t('settings.languageGerman') },
              { value: 'zh', label: t('settings.languageChinese') },
            ]}
          />
        </View>
      </StandardCard>

      <SectionHeader title={t('settings.interactionSection')} />
      <StandardCard>
        <Toggle
          title={t('settings.hapticsTitle')}
          description={t('settings.hapticsDesc')}
          value={hapticsEnabled}
          onValueChange={setHapticsEnabled}
          icon={<Vibrate size={18} color={theme.colors.primary} />}
        />
        <Divider />
        <Toggle
          title={t('settings.animationsTitle')}
          description={t('settings.animationsDesc')}
          value={animationsEnabled}
          onValueChange={setAnimationsEnabled}
          icon={<Sparkles size={18} color={theme.colors.secondary} />}
        />
      </StandardCard>

      <SectionHeader title={t('settings.versionSection')} />
      <StandardCard>
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
              {t('settings.appVersionLabel')}
            </Text>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
              v{runtimeCompat.appVersion}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
              {t('settings.protocolLabel')}
            </Text>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
              v{runtimeCompat.protocolVersion}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
              {t('settings.agentVersionLabel')}
            </Text>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
              {runtimeCompat.remoteAgentVersion ? `v${runtimeCompat.remoteAgentVersion}` : t('common.notConnected')}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
              {t('settings.androidTargetLabel')}
            </Text>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {runtimeCompat.androidTargetLabel}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
              {t('settings.compatStatusLabel')}
            </Text>
            <ConnectionBadge
              status={runtimeCompat.protocolCompatible ? 'CONNECTED' : 'FAILED'}
              label={
                runtimeCompat.protocolCompatible
                  ? t('settings.compatOk')
                  : t('settings.compatMismatch')
              }
            />
          </View>
          <Divider />
          <OutlineButton
            size="sm"
            icon={<Info size={16} color={theme.colors.primary} />}
            label={t('settings.checkUpdateBtn')}
            onPress={handleCheckUpdates}
          />
        </View>
      </StandardCard>

      <SectionHeader title={t('settings.diagnosticsSection')} />
      <StandardCard>
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
            {t('settings.diagnosticsDesc')}
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.mutedText }]}>
            {t('settings.privacyGuarantee')}
          </Text>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: 4 }}>
            <PrimaryButton
              style={{ flex: 1 }}
              size="sm"
              icon={<Bug size={16} color="#061224" />}
              label={t('settings.openBugReportBtn')}
              onPress={() => setBugModalOpen(true)}
            />
            <OutlineButton
              size="sm"
              icon={<Trash2 size={16} color={theme.colors.secondaryText} />}
              label={t('settings.clearLogsBtn')}
              onPress={handleClearDiagnostics}
            />
          </View>
        </View>
      </StandardCard>

      <SectionHeader title={t('settings.uiDemoSection')} />
      <StandardCard>
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <PrimaryButton
              style={{ flex: 1 }}
              size="sm"
              label={t('settings.previewModalBtn')}
              onPress={() => setModalOpen(true)}
            />
            <SecondaryButton
              style={{ flex: 1 }}
              size="sm"
              label={t('settings.previewSheetBtn')}
              onPress={() => setSheetOpen(true)}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <OutlineButton
              style={{ flex: 1 }}
              size="sm"
              label={t('settings.previewDialogBtn')}
              onPress={() => setConfirmOpen(true)}
            />
            <GradientButton
              style={{ flex: 1 }}
              size="sm"
              label={t('settings.previewToastBtn')}
              onPress={() => showToast(t('settings.toastMessage'))}
            />
          </View>
        </View>
      </StandardCard>

      <SectionHeader title={t('settings.connectionsSection')} />
      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ShieldCheck size={18} color={theme.colors.success} />
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('settings.connectionsActive')}
          </Text>
        </View>
      </GlassCard>

      <Modal
        visible={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        title={t('settings.updateModalTitle')}
        footer={<PrimaryButton label={t('common.close')} onPress={() => setUpdateModalOpen(false)} />}
      >
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
            {updateInfo?.source === 'local_release_metadata'
              ? t('settings.releaseCheckLocalNote')
              : updateInfo?.message ||
                `v${updateInfo?.currentAppVersion || runtimeCompat.appVersion} -> v${updateInfo?.latestAppVersion || runtimeCompat.appVersion}`}
          </Text>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
            {t('settings.updateModalBody')}
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.mutedText }]}>
            {t('settings.rollbackNote')}
          </Text>
        </View>
      </Modal>

      <Modal
        visible={bugModalOpen}
        onClose={() => setBugModalOpen(false)}
        title={t('settings.openBugReportBtn')}
        footer={
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm, width: '100%' }}>
            <OutlineButton
              style={{ flex: 1 }}
              label={t('common.close')}
              onPress={() => setBugModalOpen(false)}
            />
            <PrimaryButton
              style={{ flex: 1 }}
              icon={<Copy size={16} color="#061224" />}
              label={t('settings.copyReportBtn')}
              onPress={handleCopyBugReport}
            />
          </View>
        }
      >
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={[theme.typography.caption, { color: theme.colors.mutedText }]}>
            {t('settings.privacyGuarantee')}
          </Text>
          <TextInputField
            label={t('settings.reproLabel')}
            value={reproSteps}
            onChangeText={setReproSteps}
            placeholder={t('settings.reproPlaceholder')}
            multiline
          />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {t('settings.reportPreviewLabel')}
          </Text>
          <View
            style={{
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderColor: theme.colors.border,
              padding: 10,
              maxHeight: 190,
            }}
          >
            <Text style={[theme.typography.caption, { color: theme.colors.mainText }]}>
              {bugReportPreview}
            </Text>
          </View>
        </View>
      </Modal>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t('settings.modalTitle')}
        footer={<PrimaryButton label={t('common.close')} onPress={() => setModalOpen(false)} />}
      >
        <Text style={[theme.typography.body, { color: theme.colors.secondaryText }]}>
          {t('settings.modalBody')}
        </Text>
      </Modal>

      <BottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t('settings.sheetTitle')}
      >
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Layers size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.body, { color: theme.colors.secondaryText, flex: 1 }]}>
              {t('settings.sheetBody')}
            </Text>
          </View>
          <PrimaryButton label={t('common.close')} onPress={() => setSheetOpen(false)} />
        </View>
      </BottomSheet>

      <ConfirmationDialog
        visible={confirmOpen}
        title={t('settings.confirmTitle')}
        message={t('settings.confirmBody')}
        destructive
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          showToast(t('settings.toastMessage'));
        }}
      />
    </ScreenContainer>
  );
}
