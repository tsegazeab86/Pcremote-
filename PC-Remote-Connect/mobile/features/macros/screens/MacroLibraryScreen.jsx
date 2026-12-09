import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CONNECTION_STATUS, MACRO_EXECUTION_STATES } from '@pc-remote-connect/shared';
import { History, Play, Plus, Settings, ShieldCheck } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConnectionBadge,
  EmptyState,
  GlassCard,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SearchInput,
  SectionHeader,
  StandardCard,
  Toast,
} from '../../../components';
import { MacroIconBadge } from '../components/MacroIconBadge';
import { MacroExecutionBanner } from '../components/MacroExecutionBanner';
import { MacroConfirmModal } from '../components/MacroConfirmModal';
import { useMacroStore } from '../store/MacroStore';

export function MacroLibraryScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const pcInfo = useConnectionStore((s) => s.pcInfo);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const macros = useMacroStore((s) => s.macros);
  const initialized = useMacroStore((s) => s.initialized);
  const execution = useMacroStore((s) => s.execution);
  const initialize = useMacroStore((s) => s.initialize);
  const setNavigator = useMacroStore((s) => s.setNavigator);
  const runMacro = useMacroStore((s) => s.runMacro);
  const pauseExecution = useMacroStore((s) => s.pauseExecution);
  const resumeExecution = useMacroStore((s) => s.resumeExecution);
  const stopExecution = useMacroStore((s) => s.stopExecution);
  const clearExecutionFeedback = useMacroStore((s) => s.clearExecutionFeedback);

  const [query, setQuery] = useState('');
  const [confirmMacro, setConfirmMacro] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    setNavigator((route) => router.push(route));
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize, router, setNavigator]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return macros;
    return macros.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q)
    );
  }, [macros, query]);

  const presets = useMemo(() => filtered.filter((m) => m.isPreset), [filtered]);
  const customMacros = useMemo(() => filtered.filter((m) => !m.isPreset), [filtered]);

  const isRunning =
    execution.status === MACRO_EXECUTION_STATES.RUNNING ||
    execution.status === MACRO_EXECUTION_STATES.PAUSED;

  const handleRunPressed = async (macro) => {
    const res = await runMacro(macro.id, {
      onNavigate: (route) => router.push(route),
    });
    if (res?.requiresConfirmation) {
      setConfirmMacro(macro);
      return;
    }
    if (!res?.ok && res?.messageKey) {
      setToastMsg(t(res.messageKey));
    }
  };

  const handleConfirmRun = async () => {
    const target = confirmMacro;
    setConfirmMacro(null);
    if (!target) return;
    const res = await runMacro(target.id, {
      confirmed: true,
      onNavigate: (route) => router.push(route),
    });
    if (!res?.ok && res?.errorMessageKey) {
      setToastMsg(t(res.errorMessageKey));
    }
  };

  const renderMacroRow = (item) => {
    const enabledStepCount = (item.actions || []).filter((s) => s.enabled !== false).length;
    const targetLabel =
      item.targetPcDeviceId === 'any'
        ? t('macros.targetAnyPc')
        : item.targetPcName || item.targetPcDeviceId;

    return (
      <StandardCard key={item.id} style={{ gap: 10, opacity: item.enabled === false ? 0.65 : 1 }}>
        <Pressable
          onPress={() => router.push(`/more/macros/${item.id}`)}
          accessibilityRole="button"
          accessibilityLabel={item.name}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
        >
          <MacroIconBadge
            icon={item.icon}
            color={item.isPreset ? theme.colors.secondary : theme.colors.primary}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[theme.typography.h3, { color: theme.colors.mainText }]} numberOfLines={1}>
                {item.name}
              </Text>
              {item.isPreset ? (
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: theme.radius.pill,
                    backgroundColor: theme.colors.secondaryMuted,
                  }}
                >
                  <Text style={[theme.typography.statusLabel, { color: theme.colors.secondary }]}>
                    {t('macros.presetBadge')}
                  </Text>
                </View>
              ) : null}
            </View>
            {item.description ? (
              <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]} numberOfLines={2}>
                {item.description}
              </Text>
            ) : null}
            <Text style={[theme.typography.caption, { color: theme.colors.mutedText }]}>
              {enabledStepCount} {t('macros.stepsWord')} • {targetLabel}
            </Text>
          </View>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PrimaryButton
            style={{ flex: 1 }}
            size="sm"
            disabled={isRunning || item.enabled === false}
            icon={<Play size={15} color="#061224" />}
            label={item.enabled === false ? t('common.disabled') : t('macros.runBtn')}
            onPress={() => handleRunPressed(item)}
          />
          <OutlineButton
            size="sm"
            label={t('macros.detailsBtn')}
            onPress={() => router.push(`/more/macros/${item.id}`)}
          />
        </View>
      </StandardCard>
    );
  };

  return (
    <ScreenContainer>
      <Toast
        visible={Boolean(toastMsg)}
        message={toastMsg}
        type="warning"
        onDismiss={() => setToastMsg('')}
      />

      <AppHeader
        showBack
        title={t('macros.title')}
        subtitle={t('macros.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={isConnected ? theme.colors.success : theme.colors.secondary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {isConnected && pcInfo?.deviceName
              ? `${t('macros.activeTargetPrefix')}: ${pcInfo.deviceName}`
              : t('macros.securityNotice')}
          </Text>
        </View>
      </GlassCard>

      <MacroExecutionBanner
        execution={execution}
        onPause={pauseExecution}
        onResume={resumeExecution}
        onStop={stopExecution}
        onDismiss={clearExecutionFeedback}
      />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PrimaryButton
          style={{ flex: 1 }}
          size="sm"
          icon={<Plus size={16} color="#061224" />}
          label={t('macros.newMacroBtn')}
          onPress={() => router.push('/more/macros/builder')}
        />
        <OutlineButton
          size="sm"
          icon={<History size={16} color={theme.colors.primary} />}
          label={t('macros.historyBtn')}
          onPress={() => router.push('/more/macros/history')}
        />
        <OutlineButton
          size="sm"
          icon={<Settings size={16} color={theme.colors.mainText} />}
          label={t('macros.settingsBtn')}
          onPress={() => router.push('/more/macros/settings')}
        />
      </View>

      <SearchInput value={query} onChangeText={setQuery} />

      <SectionHeader
        title={t('macros.presetsTitle')}
        subtitle={t('macros.presetsSubtitle')}
      />
      {presets.length > 0 ? (
        <View style={{ gap: 10 }}>{presets.map(renderMacroRow)}</View>
      ) : (
        <EmptyState title={t('macros.emptyTitle')} description={t('macros.emptyDesc')} />
      )}

      <SectionHeader
        title={t('macros.customTitle')}
        subtitle={t('macros.customSubtitle')}
      />
      {customMacros.length > 0 ? (
        <View style={{ gap: 10 }}>{customMacros.map(renderMacroRow)}</View>
      ) : (
        <EmptyState
          title={t('macros.emptyCustomTitle')}
          description={t('macros.emptyCustomDesc')}
        />
      )}

      <MacroConfirmModal
        visible={Boolean(confirmMacro)}
        macro={confirmMacro}
        activePcName={pcInfo?.deviceName || null}
        onCancel={() => setConfirmMacro(null)}
        onConfirm={handleConfirmRun}
      />
    </ScreenContainer>
  );
}
