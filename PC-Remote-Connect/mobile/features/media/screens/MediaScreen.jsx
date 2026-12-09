import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertCircle, CheckCircle2, Settings, ShieldAlert, WifiOff } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  ScreenContainer,
  AppHeader,
  IconButton,
  StandardCard,
} from '../../../components';
import { useMediaController } from '../hooks/useMediaController';
import { MediaInfoCard } from '../components/MediaInfoCard';
import { PlaybackControls } from '../components/PlaybackControls';
import { VolumeControls } from '../components/VolumeControls';

export function MediaScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const ctrl = useMediaController();

  const statusTone = ctrl.lastCommandStatus
    ? ctrl.lastCommandStatus.ok && ctrl.lastCommandStatus.delivered
      ? {
          color: theme.colors.success,
          bg: theme.colors.successMuted,
          icon: <CheckCircle2 size={16} color={theme.colors.success} />,
          label: `${t(ctrl.lastCommandStatus.actionKey)} — ${t('media.status.delivered')}`,
        }
      : {
          color: ctrl.isConnected ? theme.colors.error : theme.colors.warning,
          bg: ctrl.isConnected ? theme.colors.errorMuted : theme.colors.warningMuted,
          icon: ctrl.isConnected ? (
            <AlertCircle size={16} color={theme.colors.error} />
          ) : (
            <ShieldAlert size={16} color={theme.colors.warning} />
          ),
          label: `${t(ctrl.lastCommandStatus.actionKey)} — ${t('media.status.blocked')}`,
        }
    : null;

  return (
    <ScreenContainer>
      <AppHeader
        title={t('media.title')}
        subtitle={
          ctrl.isConnected && ctrl.pcInfo?.deviceName
            ? `${ctrl.pcInfo.deviceName} • ${ctrl.activeTransport || ''}`
            : t('media.subtitle')
        }
        showBack
        rightElement={
          <IconButton
            icon={<Settings size={20} color={theme.colors.mainText} />}
            onPress={() => router.push('/more/settings')}
            accessibilityLabel={t('nav.settings')}
          />
        }
      />

      {!ctrl.isConnected ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.warningMuted,
            borderWidth: 1,
            borderColor: theme.colors.warning,
          }}
        >
          <WifiOff size={16} color={theme.colors.warning} />
          <Text style={[theme.typography.caption, { color: theme.colors.mainText, flex: 1 }]}>
            {t('media.disconnectedBanner')}
          </Text>
        </View>
      ) : null}

      {statusTone ? (
        <StandardCard
          style={{
            padding: 12,
            backgroundColor: statusTone.bg,
            borderColor: statusTone.color,
          }}
        >
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {statusTone.icon}
              <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600', flex: 1 }]}>
                {statusTone.label}
              </Text>
            </View>
            {ctrl.error ? (
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t(ctrl.error)}
              </Text>
            ) : null}
          </View>
        </StandardCard>
      ) : null}

      <MediaInfoCard
        mediaInfo={ctrl.mediaInfo}
        playbackStatus={ctrl.playbackStatus}
        isConnected={ctrl.isConnected}
        isRefreshing={ctrl.pendingCommand === 'media.actions.refresh'}
        onRefresh={ctrl.refreshStatus}
      />

      <PlaybackControls
        playbackStatus={ctrl.playbackStatus}
        onPrevious={ctrl.previousTrack}
        onToggle={ctrl.togglePlayback}
        onNext={ctrl.nextTrack}
        onPlay={ctrl.play}
        onPause={ctrl.pause}
        onStop={ctrl.stopPlayback}
      />

      <VolumeControls
        volumeLevel={ctrl.volumeLevel}
        isMuted={ctrl.isMuted}
        onVolumeDown={ctrl.volumeDown}
        onVolumeUp={ctrl.volumeUp}
        onMute={ctrl.mute}
        onUnmute={ctrl.unmute}
        onToggleMute={ctrl.toggleMute}
      />
    </ScreenContainer>
  );
}
