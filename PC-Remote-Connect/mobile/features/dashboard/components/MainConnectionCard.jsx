import React from 'react';
import { Text, View } from 'react-native';
import { Monitor, Search, PlugZap, QrCode, Unplug, ArrowLeftRight } from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { CONNECTION_STATUS, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useEntranceAnimation } from '../../../hooks/useAnimations';
import {
  GradientCard,
  ConnectionBadge,
  NetworkQualityIndicator,
  PrimaryButton,
  SecondaryButton,
  OutlineButton,
  DangerButton,
  ErrorState,
} from '../../../components';

export function MainConnectionCard({
  connectionStatus,
  pcInfo,
  activeTransport,
  preferredTransport,
  transportStatuses = [],
  connectionQuality,
  durationLabel,
  isRequestingConnection,
  lastError,
  onConnect,
  onDisconnect,
  onSwitchTransport,
  onFindPC,
  onPairQR,
  onClearError,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const entranceStyle = useEntranceAnimation({ translateY: 14 });

  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;
  const isBusy =
    isRequestingConnection ||
    connectionStatus === CONNECTION_STATUS.CONNECTING ||
    connectionStatus === CONNECTION_STATUS.AUTHENTICATING ||
    connectionStatus === CONNECTION_STATUS.DISCOVERING ||
    connectionStatus === CONNECTION_STATUS.PAIRING ||
    connectionStatus === CONNECTION_STATUS.RECONNECTING;

  const stateBorderColor =
    connectionStatus === CONNECTION_STATUS.CONNECTED
      ? theme.colors.success
      : connectionStatus === CONNECTION_STATUS.FAILED
      ? theme.colors.error
      : isBusy
      ? theme.colors.warning
      : theme.colors.glassBorder;

  const alternateTransport =
    activeTransport === TRANSPORT_TYPES.WIFI ? TRANSPORT_TYPES.BLUETOOTH : TRANSPORT_TYPES.WIFI;
  const alternateReady = Boolean(
    isConnected &&
      onSwitchTransport &&
      transportStatuses.find((item) => item.id === alternateTransport)?.available
  );

  return (
    <Animated.View style={entranceStyle}>
      <GradientCard style={{ borderColor: stateBorderColor }}>
        <View style={{ gap: theme.spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: theme.radius.md,
                  backgroundColor: isConnected ? theme.colors.successMuted : theme.colors.primaryMuted,
                  borderWidth: 1,
                  borderColor: stateBorderColor,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Monitor size={24} color={isConnected ? theme.colors.success : theme.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[theme.typography.h2, { color: theme.colors.mainText }]} numberOfLines={1}>
                  {pcInfo?.deviceName || t('dashboard.noPcConnected')}
                </Text>
                <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]} numberOfLines={2}>
                  {pcInfo?.operatingSystem
                    ? `${pcInfo.operatingSystem}${pcInfo.operatingSystemVersion ? ` ${pcInfo.operatingSystemVersion}` : ''}`
                    : t('dashboard.noPcSubtitle')}
                </Text>
              </View>
            </View>
            <ConnectionBadge status={connectionStatus} />
          </View>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: theme.spacing.md,
              paddingTop: theme.spacing.md,
              borderTopWidth: 1,
              borderTopColor: theme.colors.glassBorder,
            }}
          >
            <View style={{ minWidth: 96, gap: 2 }}>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t('dashboard.transportLabel')}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
                {activeTransport || `${preferredTransport} (${t('common.notConnected')})`}
              </Text>
            </View>

            <View style={{ minWidth: 72, gap: 2 }}>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t('dashboard.durationLabel')}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600' }]}>
                {durationLabel || '--:--'}
              </Text>
            </View>

            <View style={{ minWidth: 84, gap: 2 }}>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t('dashboard.qualityLabel')}
              </Text>
              <NetworkQualityIndicator
                bars={connectionQuality ?? 0}
                label={t('common.notConnected')}
              />
            </View>
          </View>

          {lastError ? (
            <ErrorState
              title={t('status.FAILED')}
              description={t(lastError.messageKey)}
              onRetry={() => {
                onClearError();
                onConnect();
              }}
            />
          ) : null}

          <View style={{ gap: theme.spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              {isConnected ? (
                <DangerButton
                  style={{ flex: 1 }}
                  label={t('dashboard.disconnect')}
                  icon={<Unplug size={17} color="#FFFFFF" />}
                  onPress={onDisconnect}
                />
              ) : (
                <PrimaryButton
                  style={{ flex: 1 }}
                  label={t('dashboard.findMyPc')}
                  icon={<Search size={17} color={theme.colors.onPrimary} />}
                  onPress={onFindPC}
                />
              )}

              {!isConnected ? (
                <SecondaryButton
                  style={{ flex: 1 }}
                  label={t('dashboard.connect')}
                  loading={isBusy}
                  icon={<PlugZap size={17} color={theme.colors.mainText} />}
                  onPress={onConnect}
                />
              ) : alternateReady ? (
                <OutlineButton
                  style={{ flex: 1 }}
                  label={
                    alternateTransport === TRANSPORT_TYPES.BLUETOOTH
                      ? t('dashboard.switchToBluetooth')
                      : t('dashboard.switchToWifi')
                  }
                  icon={<ArrowLeftRight size={16} color={theme.colors.primary} />}
                  onPress={() => onSwitchTransport(alternateTransport)}
                />
              ) : null}
            </View>

            {!isConnected ? (
              <OutlineButton
                size="sm"
                label={t('pairing.scanQrBtn')}
                icon={<QrCode size={16} color={theme.colors.primary} />}
                onPress={onPairQR}
              />
            ) : null}
          </View>
        </View>
      </GradientCard>
    </Animated.View>
  );
}
