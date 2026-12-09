import React from 'react';
import { Text, View } from 'react-native';
import { Cpu, MemoryStick, HardDrive, Battery, Wifi } from 'lucide-react-native';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  SectionHeader,
  StandardCard,
  ProgressBar,
  SkeletonLoader,
} from '../../../components';

function MonitoringGaugeCard({ label, icon, percentValue, displayValue, accentColor, isLoading, unavailableLabel }) {
  const { theme } = useTheme();
  const hasNumeric = typeof percentValue === 'number';
  const hasDisplay = Boolean(displayValue);

  return (
    <StandardCard style={{ flex: 1, minWidth: 145 }}>
      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
            {label}
          </Text>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.elevated,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </View>
        </View>

        {isLoading ? (
          <SkeletonLoader height={22} width="60%" />
        ) : (
          <Text
            style={[
              theme.typography.h2,
              { color: hasNumeric || hasDisplay ? accentColor : theme.colors.secondaryText },
            ]}
            numberOfLines={1}
          >
            {hasNumeric ? `${Math.round(percentValue)}%` : displayValue || '--'}
          </Text>
        )}

        {hasNumeric ? (
          <ProgressBar progress={percentValue} showPercent={false} color={accentColor} />
        ) : (
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]} numberOfLines={1}>
            {unavailableLabel}
          </Text>
        )}
      </View>
    </StandardCard>
  );
}

export function SystemMonitoringGrid({ pcInfo, connectionStatus }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const isLoading =
    connectionStatus === CONNECTION_STATUS.CONNECTING ||
    connectionStatus === CONNECTION_STATUS.AUTHENTICATING;
  const unavailableLabel = t('dashboard.waitingForPc');

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SectionHeader
        title={t('dashboard.monitoringTitle')}
        subtitle={t('dashboard.monitoringSubtitle')}
      />

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <MonitoringGaugeCard
          label={t('dashboard.monitoring.cpu')}
          icon={<Cpu size={16} color={theme.colors.primary} />}
          percentValue={pcInfo?.cpuUsage}
          accentColor={theme.colors.primary}
          isLoading={isLoading}
          unavailableLabel={unavailableLabel}
        />
        <MonitoringGaugeCard
          label={t('dashboard.monitoring.ram')}
          icon={<MemoryStick size={16} color={theme.colors.secondary} />}
          percentValue={pcInfo?.memoryUsage}
          accentColor={theme.colors.secondary}
          isLoading={isLoading}
          unavailableLabel={unavailableLabel}
        />
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <MonitoringGaugeCard
          label={t('dashboard.monitoring.storage')}
          icon={<HardDrive size={16} color={theme.colors.success} />}
          percentValue={pcInfo?.diskUsage}
          accentColor={theme.colors.success}
          isLoading={isLoading}
          unavailableLabel={unavailableLabel}
        />
        <MonitoringGaugeCard
          label={t('dashboard.monitoring.battery')}
          icon={<Battery size={16} color={theme.colors.warning} />}
          percentValue={pcInfo?.batteryLevel}
          accentColor={theme.colors.warning}
          isLoading={isLoading}
          unavailableLabel={unavailableLabel}
        />
      </View>

      <MonitoringGaugeCard
        label={t('dashboard.monitoring.network')}
        icon={<Wifi size={16} color={theme.colors.primary} />}
        displayValue={pcInfo?.networkStatus}
        accentColor={theme.colors.primary}
        isLoading={isLoading}
        unavailableLabel={unavailableLabel}
      />
    </View>
  );
}
