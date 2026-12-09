import React, { useMemo } from 'react';
import { Image, Modal as RNModal, Pressable, Text, View } from 'react-native';
import { Bluetooth, Minimize2, Monitor, MonitorOff, RotateCw, Square, WifiOff } from 'lucide-react-native';
import { SCREEN_STREAM_STATES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { EmptyState, ErrorState, Loader, StandardCard } from '../../../components';
import { StreamStatusIndicator } from './StreamStatusIndicator';

export function ScreenViewer({
  streamState,
  isConnected,
  isWifiConnected,
  activeTransport,
  currentFrame,
  previousFrameUri,
  metrics,
  stopReason,
  error,
  fullScreen,
  landscapeLocked,
  onRetry,
  onStop,
  onToggleFullScreen,
  onToggleLandscape,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const aspectRatio = useMemo(() => {
    const w = currentFrame?.width || metrics?.actualWidth || 16;
    const h = currentFrame?.height || metrics?.actualHeight || 9;
    if (!w || !h) return 16 / 9;
    return Math.max(0.5, Math.min(3.5, w / h));
  }, [currentFrame?.width, currentFrame?.height, metrics?.actualWidth, metrics?.actualHeight]);

  const resolvedErrorText = useMemo(() => {
    if (!error) return null;
    if (error.messageKey) {
      const translated = t(error.messageKey, '');
      if (translated) return translated;
    }
    return error.message || t('screen.errors.streamFailed');
  }, [error, t]);

  const renderViewerSurface = (isFullModal = false) => {
    // Disconnected or Bluetooth-only guard states
    if (!isConnected) {
      return (
        <EmptyState
          icon={<WifiOff size={28} color={theme.colors.secondaryText} />}
          title={t('screen.disconnectedTitle')}
          description={t('screen.disconnectedDesc')}
        />
      );
    }

    if (!isWifiConnected && activeTransport === TRANSPORT_TYPES.BLUETOOTH) {
      return (
        <EmptyState
          icon={<Bluetooth size={28} color={theme.colors.warning} />}
          title={t('screen.bluetoothRejectedTitle')}
          description={t('screen.bluetoothRejectedDesc')}
        />
      );
    }

    // Fatal or unrecovered stream error with no live frame
    if (streamState === SCREEN_STREAM_STATES.ERROR && !currentFrame) {
      return (
        <ErrorState
          title={t('screen.errors.title')}
          description={resolvedErrorText}
          onRetry={onRetry}
        />
      );
    }

    // Active frame available (view-only Image preserving desktop aspect ratio, double-buffered)
    if (currentFrame?.uri) {
      return (
        <View
          style={{
            width: '100%',
            flex: isFullModal ? 1 : undefined,
            aspectRatio: isFullModal ? undefined : aspectRatio,
            minHeight: isFullModal ? undefined : 210,
            backgroundColor: '#050811',
            borderRadius: isFullModal ? 0 : theme.radius.lg,
            overflow: 'hidden',
            borderWidth: isFullModal ? 0 : 1,
            borderColor: theme.colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {previousFrameUri ? (
            <Image
              source={{ uri: previousFrameUri }}
              resizeMode="contain"
              fadeDuration={0}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100%',
                height: '100%',
              }}
            />
          ) : null}
          <Image
            source={{ uri: currentFrame.uri }}
            resizeMode="contain"
            fadeDuration={0}
            style={{
              width: '100%',
              height: '100%',
            }}
          />
        </View>
      );
    }

    // Starting / waiting for first real Windows desktop frame
    if (streamState === SCREEN_STREAM_STATES.STARTING) {
      return (
        <View
          style={{
            minHeight: 220,
            borderRadius: theme.radius.lg,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            padding: theme.spacing.xl,
            gap: theme.spacing.md,
          }}
        >
          <Loader label={t('screen.bufferingLabel')} />
        </View>
      );
    }

    // Idle state (stopped or ready to start explicitly)
    const stoppedByOwner = stopReason === 'stopped_by_owner';
    return (
      <EmptyState
        icon={
          stoppedByOwner ? (
            <MonitorOff size={28} color={theme.colors.warning} />
          ) : (
            <Monitor size={28} color={theme.colors.primary} />
          )
        }
        title={t('screen.inactiveTitle')}
        description={stoppedByOwner ? t('screen.stoppedByOwnerDesc') : t('screen.inactiveDesc')}
      />
    );
  };

  return (
    <>
      <StandardCard style={{ padding: currentFrame?.uri ? 8 : undefined }}>
        {renderViewerSurface(false)}
      </StandardCard>

      {/* Non-fatal recoverable inline error banner if a frame fails mid-stream */}
      {resolvedErrorText && currentFrame?.uri ? (
        <View
          style={{
            padding: theme.spacing.md,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.warningMuted,
            borderWidth: 1,
            borderColor: theme.colors.warning,
          }}
        >
          <Text style={[theme.typography.caption, { color: theme.colors.warning }]}>
            {resolvedErrorText}
          </Text>
        </View>
      ) : null}

      {/* Full-Screen / Landscape Modal View */}
      <RNModal
        visible={Boolean(fullScreen)}
        animationType="fade"
        supportedOrientations={['portrait', 'landscape']}
        statusBarTranslucent
        onRequestClose={onToggleFullScreen}
      >
        <View style={{ flex: 1, backgroundColor: '#050811' }}>
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            {renderViewerSurface(true)}
          </View>

          {/* Floating Glass Overlay Bar */}
          <View
            style={{
              position: 'absolute',
              top: 38,
              left: 16,
              right: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: theme.radius.lg,
              backgroundColor: 'rgba(11, 16, 32, 0.78)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.14)',
              gap: 10,
            }}
          >
            <StreamStatusIndicator
              streamState={streamState}
              measuredFps={metrics?.measuredFps || 0}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable
                onPress={onToggleLandscape}
                accessibilityRole="button"
                accessibilityLabel={landscapeLocked ? t('screen.portraitEnter') : t('screen.landscapeEnter')}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  borderRadius: theme.radius.md,
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <RotateCw size={16} color="#FFFFFF" />
                <Text style={[theme.typography.caption, { color: '#FFFFFF' }]}>
                  {landscapeLocked ? t('screen.portraitEnter') : t('screen.landscapeEnter')}
                </Text>
              </Pressable>

              <Pressable
                onPress={onStop}
                accessibilityRole="button"
                accessibilityLabel={t('screen.stopPreview')}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  borderRadius: theme.radius.md,
                  backgroundColor: theme.colors.error,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Square size={14} color="#FFFFFF" />
                <Text style={[theme.typography.caption, { color: '#FFFFFF', fontWeight: '700' }]}>
                  {t('screen.stopPreview')}
                </Text>
              </Pressable>

              <Pressable
                onPress={onToggleFullScreen}
                accessibilityRole="button"
                accessibilityLabel={t('screen.fullScreenExit')}
                style={{
                  padding: 8,
                  borderRadius: theme.radius.md,
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                }}
              >
                <Minimize2 size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>
      </RNModal>
    </>
  );
}
