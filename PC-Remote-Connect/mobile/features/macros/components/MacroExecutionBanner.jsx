import React from 'react';
import { Text, View } from 'react-native';
import { MACRO_EXECUTION_STATES } from '@pc-remote-connect/shared';
import { Pause, Play, Square, X } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  DangerButton,
  ElevatedCard,
  OutlineButton,
  PrimaryButton,
  ProgressBar,
} from '../../../components';

export function MacroExecutionBanner({
  execution,
  onPause,
  onResume,
  onStop,
  onDismiss,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  if (!execution || execution.status === MACRO_EXECUTION_STATES.IDLE) {
    return null;
  }

  const isRunning = execution.status === MACRO_EXECUTION_STATES.RUNNING;
  const isPaused = execution.status === MACRO_EXECUTION_STATES.PAUSED;
  const isActive = isRunning || isPaused;

  const progressRatio =
    execution.totalSteps > 0
      ? Math.min(100, Math.round((execution.completedSteps / execution.totalSteps) * 100))
      : 0;

  const accentColor = isActive
    ? theme.colors.primary
    : execution.status === MACRO_EXECUTION_STATES.COMPLETED
    ? theme.colors.success
    : execution.status === MACRO_EXECUTION_STATES.CANCELLED
    ? theme.colors.warning
    : theme.colors.error;

  const statusText = t(`macros.states.${execution.status}`, execution.status);

  return (
    <ElevatedCard style={{ gap: 10, borderColor: accentColor, borderWidth: 1.5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[theme.typography.h3, { color: theme.colors.mainText }]} numberOfLines={1}>
            {execution.macroName || t('macros.title')}
          </Text>
          <Text style={[theme.typography.caption, { color: accentColor, fontWeight: '700' }]}>
            {statusText} • {execution.completedSteps}/{execution.totalSteps} {t('macros.stepsWord')}
          </Text>
        </View>
        {!isActive && onDismiss ? (
          <OutlineButton
            size="sm"
            label={t('common.close')}
            icon={<X size={14} color={theme.colors.mainText} />}
            onPress={onDismiss}
          />
        ) : null}
      </View>

      <ProgressBar progress={progressRatio} color={accentColor} />

      {isActive && execution.currentStepLabel ? (
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
          {t('macros.currentStepLabel')}: {execution.currentStepLabel}
        </Text>
      ) : null}

      {!isActive && execution.errorMessageKey ? (
        <Text style={[theme.typography.caption, { color: accentColor }]}>
          {t(execution.errorMessageKey)}
        </Text>
      ) : null}

      {isActive ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {isRunning ? (
            <OutlineButton
              style={{ flex: 1 }}
              size="sm"
              label={t('macros.pauseBtn')}
              icon={<Pause size={15} color={theme.colors.primary} />}
              onPress={onPause}
            />
          ) : (
            <PrimaryButton
              style={{ flex: 1 }}
              size="sm"
              label={t('macros.resumeBtn')}
              icon={<Play size={15} color="#061224" />}
              onPress={onResume}
            />
          )}
          <DangerButton
            style={{ flex: 1 }}
            size="sm"
            label={t('macros.stopBtn')}
            icon={<Square size={15} color="#FFFFFF" />}
            onPress={onStop}
          />
        </View>
      ) : null}
    </ElevatedCard>
  );
}
