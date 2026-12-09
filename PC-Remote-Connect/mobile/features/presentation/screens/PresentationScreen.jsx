import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { ChevronLeft, ChevronRight, MonitorOff, Play, RotateCcw, Square } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConnectionBadge,
  DangerButton,
  ErrorState,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  StandardCard,
} from '../../../components';
import { usePresentationStore } from '../store/presentationStore';

function formatElapsed(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PresentationScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const presenting = usePresentationStore((s) => s.presenting);
  const blackScreen = usePresentationStore((s) => s.blackScreen);
  const timerRunning = usePresentationStore((s) => s.timerRunning);
  const elapsedSeconds = usePresentationStore((s) => s.elapsedSeconds);
  const slideActionCount = usePresentationStore((s) => s.slideActionCount);
  const error = usePresentationStore((s) => s.error);

  const tickTimer = usePresentationStore((s) => s.tickTimer);
  const resetTimer = usePresentationStore((s) => s.resetTimer);
  const toggleTimer = usePresentationStore((s) => s.toggleTimer);
  const nextSlide = usePresentationStore((s) => s.nextSlide);
  const previousSlide = usePresentationStore((s) => s.previousSlide);
  const startSlideshow = usePresentationStore((s) => s.startSlideshow);
  const endSlideshow = usePresentationStore((s) => s.endSlideshow);
  const toggleBlackScreen = usePresentationStore((s) => s.toggleBlackScreen);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const timer = setInterval(() => {
      tickTimer();
    }, 1000);
    return () => clearInterval(timer);
  }, [tickTimer, timerRunning]);

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('presentation.title')}
        subtitle={t('presentation.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      {!isConnected ? (
        <ErrorState
          title={t('presentation.notConnectedTitle')}
          description={t('presentation.notConnectedDesc')}
        />
      ) : null}

      <StandardCard style={{ alignItems: 'center', gap: 10, paddingVertical: 20 }}>
        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
          {t('presentation.timerLabel')}
        </Text>
        <Text style={[theme.typography.display, { color: theme.colors.mainText, fontVariant: ['tabular-nums'] }]}>
          {formatElapsed(elapsedSeconds)}
        </Text>
        <Text style={[theme.typography.caption, { color: theme.colors.primary }]}>
          {`${t('presentation.slideStepLabel')}: ${slideActionCount}`}
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <SecondaryButton
            label={timerRunning ? t('presentation.pauseTimer') : t('presentation.resumeTimer')}
            onPress={toggleTimer}
            size="sm"
          />
          <OutlineButton
            label={t('presentation.resetTimer')}
            icon={<RotateCcw size={14} color={theme.colors.primary} />}
            onPress={resetTimer}
            size="sm"
          />
        </View>
      </StandardCard>

      {error ? (
        <StandardCard style={{ borderColor: theme.colors.error }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.error }]}>
            {error.startsWith('presentation.') ? t(error) : error}
          </Text>
        </StandardCard>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <SecondaryButton
            label={t('presentation.previousSlide')}
            icon={<ChevronLeft size={22} color={theme.colors.mainText} />}
            size="lg"
            disabled={!isConnected}
            onPress={previousSlide}
          />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label={t('presentation.nextSlide')}
            icon={<ChevronRight size={22} color="#FFFFFF" />}
            size="lg"
            disabled={!isConnected}
            onPress={nextSlide}
          />
        </View>
      </View>

      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label={t('presentation.startShow')}
              icon={<Play size={16} color="#FFFFFF" />}
              disabled={!isConnected}
              onPress={startSlideshow}
            />
          </View>
          <View style={{ flex: 1 }}>
            <DangerButton
              label={t('presentation.endShow')}
              icon={<Square size={16} color="#FFFFFF" />}
              disabled={!isConnected}
              onPress={endSlideshow}
            />
          </View>
        </View>

        <OutlineButton
          label={blackScreen ? t('presentation.blackScreenOn') : t('presentation.blackScreenOff')}
          icon={<MonitorOff size={18} color={theme.colors.primary} />}
          disabled={!isConnected}
          onPress={toggleBlackScreen}
        />

        <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, textAlign: 'center' }]}>
          {presenting ? t('presentation.presentingActive') : t('presentation.hotkeyHint')}
        </Text>
      </StandardCard>
    </ScreenContainer>
  );
}
