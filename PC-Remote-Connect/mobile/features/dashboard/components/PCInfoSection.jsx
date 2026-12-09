import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { SectionHeader, StandardCard, Divider } from '../../../components';
import { formatUptime } from '../models/pcInfoModel';

function InfoRow({ label, value, isUnavailable }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 6 }}>
      <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, flex: 1 }]}>
        {label}
      </Text>
      <Text
        style={[
          theme.typography.bodySmall,
          {
            color: isUnavailable ? theme.colors.secondaryText : theme.colors.mainText,
            fontWeight: isUnavailable ? '400' : '600',
            textAlign: 'right',
            flex: 1,
          },
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

export function PCInfoSection({ pcInfo }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const waitingLabel = t('dashboard.waitingForPc');

  const formatPercent = (val) => (typeof val === 'number' ? `${Math.round(val)}%` : waitingLabel);
  const uptimeFormatted = formatUptime(pcInfo?.uptime);

  const rows = [
    { key: 'pcName', value: pcInfo?.deviceName || waitingLabel, unavailable: !pcInfo?.deviceName },
    {
      key: 'windowsVersion',
      value: pcInfo?.operatingSystem
        ? `${pcInfo.operatingSystem}${pcInfo.operatingSystemVersion ? ` ${pcInfo.operatingSystemVersion}` : ''}`
        : waitingLabel,
      unavailable: !pcInfo?.operatingSystem,
    },
    { key: 'cpuUsage', value: formatPercent(pcInfo?.cpuUsage), unavailable: typeof pcInfo?.cpuUsage !== 'number' },
    { key: 'ramUsage', value: formatPercent(pcInfo?.memoryUsage), unavailable: typeof pcInfo?.memoryUsage !== 'number' },
    { key: 'diskUsage', value: formatPercent(pcInfo?.diskUsage), unavailable: typeof pcInfo?.diskUsage !== 'number' },
    { key: 'batteryLevel', value: formatPercent(pcInfo?.batteryLevel), unavailable: typeof pcInfo?.batteryLevel !== 'number' },
    { key: 'networkStatus', value: pcInfo?.networkStatus || waitingLabel, unavailable: !pcInfo?.networkStatus },
    { key: 'uptime', value: uptimeFormatted || waitingLabel, unavailable: !uptimeFormatted },
  ];

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SectionHeader
        title={t('dashboard.pcInfoTitle')}
        subtitle={t('dashboard.pcInfoSubtitle')}
      />

      <StandardCard>
        {rows.map((row, idx) => (
          <React.Fragment key={row.key}>
            <InfoRow
              label={t(`dashboard.pcFields.${row.key}`)}
              value={row.value}
              isUnavailable={row.unavailable}
            />
            {idx < rows.length - 1 ? <Divider verticalSpace={2} /> : null}
          </React.Fragment>
        ))}
      </StandardCard>
    </View>
  );
}
