import React, { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import {
  Activity,
  BatteryCharging,
  Cpu,
  HardDrive,
  Laptop,
  Pause,
  Play,
  RefreshCw,
  Wifi,
} from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConnectionBadge,
  ErrorState,
  OutlineButton,
  ProgressBar,
  ScreenContainer,
  SecondaryButton,
  StandardCard,
} from '../../../components';

function formatUptime(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hrs}h ${mins}m`;
}

export function PCMonitorScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const isFocused = useIsFocused();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const pcInfo = useConnectionStore((s) => s.pcInfo);
  const lastMetricsUpdatedAt = useConnectionStore((s) => s.lastMetricsUpdatedAt);
  const requestMonitorMetrics = useConnectionStore((s) => s.requestMonitorMetrics);

  const [paused, setPaused] = useState(false);
  const [appState, setAppState] = useState(AppState.currentState || 'active');
  const [refreshing, setRefreshing] = useState(false);

  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;
  const pollingActive = isConnected && isFocused && !paused && appState === 'active';

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppState(nextState);
    });
    return () => sub?.remove?.();
  }, []);

  useEffect(() => {
    if (!pollingActive) return undefined;
    requestMonitorMetrics();
    const timer = setInterval(() => {
      requestMonitorMetrics();
    }, 3000);
    return () => clearInterval(timer);
  }, [pollingActive, requestMonitorMetrics]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await requestMonitorMetrics();
    setRefreshing(false);
  };

  const na = t('common.notAvailable');
  const uptimeText = formatUptime(pcInfo?.uptime);

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('monitor.title')}
        subtitle={t('monitor.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      {!isConnected ? (
        <ErrorState
          title={t('monitor.notConnectedTitle')}
          description={t('monitor.notConnectedDesc')}
        />
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <SecondaryButton
            label={paused ? t('monitor.resumePolling') : t('monitor.pausePolling')}
            icon={paused ? <Play size={16} color={theme.colors.mainText} /> : <Pause size={16} color={theme.colors.mainText} />}
            disabled={!isConnected}
            onPress={() => setPaused((p) => !p)}
          />
        </View>
        <OutlineButton
          label={t('common.refresh')}
          icon={<RefreshCw size={16} color={theme.colors.primary} />}
          disabled={!isConnected || refreshing}
          onPress={handleManualRefresh}
        />
      </View>

      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Laptop size={20} color={theme.colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
              {pcInfo?.deviceName || na}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
              {pcInfo ? `${pcInfo.operatingSystem} ${pcInfo.operatingSystemVersion || ''}`.trim() : na}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {`${t('monitor.agentStatus')}: ${pcInfo?.agentStatus || (isConnected ? 'running' : na)}`}
          </Text>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {`${t('monitor.lastUpdated')}: ${
              lastMetricsUpdatedAt ? new Date(lastMetricsUpdatedAt).toLocaleTimeString() : na
            }`}
          </Text>
        </View>
      </StandardCard>

      <StandardCard style={{ gap: 14 }}>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Cpu size={16} color={theme.colors.primary} />
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {`${t('monitor.cpuUsage')}: ${typeof pcInfo?.cpuUsage === 'number' ? `${pcInfo.cpuUsage}%` : na}`}
            </Text>
          </View>
          <ProgressBar progress={pcInfo?.cpuUsage ?? 0} showPercent={false} />
        </View>

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Activity size={16} color={theme.colors.secondary} />
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {`${t('monitor.memoryUsage')}: ${typeof pcInfo?.memoryUsage === 'number' ? `${pcInfo.memoryUsage}%` : na}`}
            </Text>
          </View>
          <ProgressBar progress={pcInfo?.memoryUsage ?? 0} color={theme.colors.secondary} showPercent={false} />
        </View>

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <HardDrive size={16} color={theme.colors.warning} />
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {`${t('monitor.diskUsage')}: ${typeof pcInfo?.diskUsage === 'number' ? `${pcInfo.diskUsage}%` : na}`}
            </Text>
          </View>
          <ProgressBar progress={pcInfo?.diskUsage ?? 0} color={theme.colors.warning} showPercent={false} />
        </View>
      </StandardCard>

      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <BatteryCharging size={18} color={theme.colors.success} />
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {t('monitor.batteryLabel')}
            </Text>
          </View>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
            {typeof pcInfo?.batteryLevel === 'number'
              ? `${pcInfo.batteryLevel}%${pcInfo.isCharging ? ` (${t('monitor.charging')})` : ''}`
              : na}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Wifi size={18} color={theme.colors.primary} />
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {t('monitor.networkLabel')}
            </Text>
          </View>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
            {pcInfo?.networkStatus || na}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
            {t('monitor.uptimeLabel')}
          </Text>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
            {uptimeText || na}
          </Text>
        </View>
      </StandardCard>
    </ScreenContainer>
  );
}
