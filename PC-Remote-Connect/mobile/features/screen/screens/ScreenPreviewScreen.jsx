import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { ShieldCheck, Wifi } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { AppHeader, ConnectionBadge, GlassCard, ScreenContainer } from '../../../components';
import { useScreenStream } from '../hooks/useScreenStream';
import { StreamStatusIndicator } from '../components/StreamStatusIndicator';
import { ScreenViewer } from '../components/ScreenViewer';
import { ScreenToolbar } from '../components/ScreenToolbar';
import { StreamQualitySelector } from '../components/StreamQualitySelector';

export function ScreenPreviewScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [qualityModalOpen, setQualityModalOpen] = useState(false);

  const {
    streamState,
    active,
    settings,
    effectiveSettings,
    displays,
    currentFrame,
    previousFrameUri,
    metrics,
    fullScreen,
    landscapeLocked,
    stopReason,
    error,
    connectionStatus,
    activeTransport,
    pcInfo,
    isConnected,
    isWifiConnected,
    startPreview,
    stopPreview,
    updateSettings,
    toggleFullScreen,
    toggleLandscape,
  } = useScreenStream();

  const headerSubtitle = pcInfo?.pcName
    ? `${pcInfo.pcName} • ${t('screen.subtitle')}`
    : t('screen.subtitle');

  return (
    <ScreenContainer>
      <AppHeader
        title={t('screen.title')}
        subtitle={headerSubtitle}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <StreamStatusIndicator
        streamState={streamState}
        measuredFps={metrics?.measuredFps || 0}
      />

      {/* Explicit View-Only Privacy Reminder */}
      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('screen.privacyBanner')}
          </Text>
        </View>
      </GlassCard>

      {/* Main Aspect-Preserving Screen Viewer + Full-Screen Overlay */}
      <ScreenViewer
        streamState={streamState}
        isConnected={isConnected}
        isWifiConnected={isWifiConnected}
        activeTransport={activeTransport}
        currentFrame={currentFrame}
        previousFrameUri={previousFrameUri}
        metrics={metrics}
        stopReason={stopReason}
        error={error}
        fullScreen={fullScreen}
        landscapeLocked={landscapeLocked}
        onRetry={() => startPreview()}
        onStop={() => stopPreview('user_stopped')}
        onToggleFullScreen={toggleFullScreen}
        onToggleLandscape={toggleLandscape}
      />

      {/* Stream Controls & Real Telemetry */}
      <ScreenToolbar
        streamState={streamState}
        active={active}
        isWifiConnected={isWifiConnected}
        isConnected={isConnected}
        activeTransport={activeTransport}
        settings={settings}
        effectiveSettings={effectiveSettings}
        metrics={metrics}
        fullScreen={fullScreen}
        landscapeLocked={landscapeLocked}
        onStart={() => startPreview()}
        onStop={() => stopPreview('user_stopped')}
        onToggleFullScreen={toggleFullScreen}
        onToggleLandscape={toggleLandscape}
        onOpenSettings={() => setQualityModalOpen(true)}
      />

      {/* Wi-Fi Only Explanation Card */}
      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Wifi size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('screen.wifiNotice')}
          </Text>
        </View>
      </GlassCard>

      {/* Live Quality, FPS & Display Sheet */}
      <StreamQualitySelector
        visible={qualityModalOpen}
        onClose={() => setQualityModalOpen(false)}
        settings={settings}
        effectiveSettings={effectiveSettings}
        displays={displays}
        onUpdateSettings={updateSettings}
      />
    </ScreenContainer>
  );
}
