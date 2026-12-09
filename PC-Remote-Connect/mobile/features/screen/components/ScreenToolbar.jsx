import React from 'react';
import { Text, View } from 'react-native';
import {
  Maximize2,
  Minimize2,
  Play,
  RotateCw,
  SlidersHorizontal,
  Square,
} from 'lucide-react-native';
import { SCREEN_STREAM_STATES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  DangerButton,
  GlassCard,
  OutlineButton,
  PrimaryButton,
  SecondaryButton,
} from '../../../components';

function TelemetryCell({ label, value, theme }) {
  return (
    <View
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: 10,
        paddingVertical: 8,
        gap: 2,
      }}
    >
      <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function ScreenToolbar({
  streamState,
  active,
  isWifiConnected,
  isConnected,
  activeTransport,
  settings,
  effectiveSettings,
  metrics,
  fullScreen,
  landscapeLocked,
  onStart,
  onStop,
  onToggleFullScreen,
  onToggleLandscape,
  onOpenSettings,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const isStarting = streamState === SCREEN_STREAM_STATES.STARTING;
  const isStopping = streamState === SCREEN_STREAM_STATES.STOPPING;
  const isLiveOrStarting = active || isStarting;

  const actualResolution =
    metrics?.actualWidth && metrics?.actualHeight
      ? `${metrics.actualWidth}×${metrics.actualHeight}`
      : '—';

  const fpsDisplay = isLiveOrStarting
    ? `${metrics?.measuredFps || 0} / ${effectiveSettings?.fps || settings.fps}`
    : `${settings.fps} FPS`;

  const qualityLabel = t(
    `screen.qualitySheet.qualities.${effectiveSettings?.quality || settings.quality}`
  );

  const networkLabel = isWifiConnected
    ? t('screen.telemetry.wifiActive')
    : isConnected && activeTransport === TRANSPORT_TYPES.BLUETOOTH
      ? t('screen.telemetry.bluetoothOnly')
      : t('screen.telemetry.offline');

  const latencyLabel =
    typeof metrics?.latencyMs === 'number' && metrics.latencyMs >= 0
      ? `${metrics.latencyMs} ms`
      : '—';

  return (
    <GlassCard>
      <View style={{ gap: theme.spacing.md }}>
        {/* Primary Start / Stop CTA */}
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {isLiveOrStarting ? (
            <DangerButton
              label={isStopping ? t('screen.stoppingPreview') : t('screen.stopPreview')}
              onPress={onStop}
              loading={isStopping}
              icon={<Square size={16} color="#FFFFFF" />}
              style={{ flex: 1 }}
            />
          ) : (
            <PrimaryButton
              label={isStarting ? t('screen.startingPreview') : t('screen.startPreview')}
              onPress={onStart}
              disabled={!isWifiConnected || isStarting}
              loading={isStarting}
              icon={<Play size={16} color="#FFFFFF" />}
              style={{ flex: 1 }}
            />
          )}

          <SecondaryButton
            label={t('screen.settingsBtn')}
            onPress={onOpenSettings}
            icon={<SlidersHorizontal size={16} color={theme.colors.mainText} />}
          />
        </View>

        {/* Full-screen and Landscape orientation controls */}
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <OutlineButton
            label={fullScreen ? t('screen.fullScreenExit') : t('screen.fullScreenEnter')}
            onPress={onToggleFullScreen}
            disabled={!isLiveOrStarting}
            size="sm"
            icon={
              fullScreen ? (
                <Minimize2 size={15} color={theme.colors.mainText} />
              ) : (
                <Maximize2 size={15} color={theme.colors.mainText} />
              )
            }
            style={{ flex: 1 }}
          />
          <OutlineButton
            label={landscapeLocked ? t('screen.portraitEnter') : t('screen.landscapeEnter')}
            onPress={onToggleLandscape}
            disabled={!isLiveOrStarting}
            size="sm"
            icon={<RotateCw size={15} color={theme.colors.mainText} />}
            style={{ flex: 1 }}
          />
        </View>

        {/* Real Measured Stream Information */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <TelemetryCell label={t('screen.telemetry.resolution')} value={actualResolution} theme={theme} />
          <TelemetryCell label={t('screen.telemetry.fps')} value={fpsDisplay} theme={theme} />
          <TelemetryCell label={t('screen.telemetry.quality')} value={qualityLabel} theme={theme} />
          <TelemetryCell label={t('screen.telemetry.network')} value={networkLabel} theme={theme} />
          <TelemetryCell label={t('screen.telemetry.latency')} value={latencyLabel} theme={theme} />
          <TelemetryCell
            label={t('screen.telemetry.dropped')}
            value={String(metrics?.framesDropped ?? 0)}
            theme={theme}
          />
        </View>
      </View>
    </GlassCard>
  );
}
