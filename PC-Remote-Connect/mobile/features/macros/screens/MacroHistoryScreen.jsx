import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { MACRO_EXECUTION_STATES } from '@pc-remote-connect/shared';
import { Trash2 } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  AppHeader,
  ConfirmationDialog,
  DangerButton,
  EmptyState,
  ScreenContainer,
  StandardCard,
} from '../../../components';
import { useMacroStore } from '../store/MacroStore';

export function MacroHistoryScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const history = useMacroStore((s) => s.history);
  const initialized = useMacroStore((s) => s.initialized);
  const initialize = useMacroStore((s) => s.initialize);
  const clearHistory = useMacroStore((s) => s.clearHistory);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  const statusColor = (status) => {
    if (status === MACRO_EXECUTION_STATES.COMPLETED) return theme.colors.success;
    if (status === MACRO_EXECUTION_STATES.CANCELLED) return theme.colors.warning;
    return theme.colors.error;
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('macros.history.title')}
        subtitle={t('macros.history.subtitle')}
        showStatus={false}
      />

      {history.length > 0 ? (
        <DangerButton
          size="sm"
          icon={<Trash2 size={15} color="#FFFFFF" />}
          label={t('macros.history.clearBtn')}
          onPress={() => setConfirmClearOpen(true)}
        />
      ) : null}

      {history.length === 0 ? (
        <EmptyState
          title={t('macros.history.emptyTitle')}
          description={t('macros.history.emptyDesc')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {history.map((entry) => {
            const color = statusColor(entry.status);
            return (
              <StandardCard key={entry.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={[theme.typography.h3, { color: theme.colors.mainText, flex: 1 }]} numberOfLines={1}>
                    {entry.macroName}
                  </Text>
                  <Text style={[theme.typography.statusLabel, { color }]}>
                    {t(`macros.states.${entry.status}`, entry.status)}
                  </Text>
                </View>

                <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                  {entry.completedSteps}/{entry.totalSteps} {t('macros.stepsWord')} • {entry.durationMs} ms •{' '}
                  {entry.targetPcName || entry.targetPcDeviceId}
                </Text>

                {entry.errorMessageKey ? (
                  <Text style={[theme.typography.caption, { color }]}>
                    {t(entry.errorMessageKey)}
                  </Text>
                ) : null}

                <Text style={[theme.typography.caption, { color: theme.colors.mutedText }]}>
                  {new Date(entry.finishedAt).toLocaleString()}
                </Text>
              </StandardCard>
            );
          })}
        </View>
      )}

      <ConfirmationDialog
        visible={confirmClearOpen}
        title={t('macros.history.clearConfirmTitle')}
        message={t('macros.history.clearConfirmMsg')}
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={async () => {
          setConfirmClearOpen(false);
          await clearHistory();
        }}
      />
    </ScreenContainer>
  );
}
