import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Wifi, Bluetooth, Sparkles, CheckCircle2, ShieldAlert } from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { BLE_PERMISSION_STATES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { usePressAnimation } from '../../../hooks/useAnimations';
import { TRANSPORT_AVAILABILITY } from '../../../services/connection/TransportRegistry';
import { OutlineButton, SectionHeader } from '../../../components';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function MethodOptionCard({
  title,
  description,
  availabilityLabel,
  availabilityColor,
  icon,
  selected,
  onPress,
  footer,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { animatedStyle, onPressIn, onPressOut } = usePressAnimation({ pressedScale: 0.98 });

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[
        animatedStyle,
        theme.shadows.card,
        {
          backgroundColor: selected ? theme.colors.elevated : theme.colors.surface,
          borderRadius: theme.radius.lg,
          borderWidth: 1.5,
          borderColor: selected ? theme.colors.primary : theme.colors.border,
          padding: theme.spacing.lg,
          gap: 8,
        },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: theme.radius.md,
              backgroundColor: selected ? theme.colors.primaryMuted : theme.colors.elevated,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[theme.typography.h3, { color: theme.colors.mainText }]} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[theme.typography.caption, { color: availabilityColor }]} numberOfLines={2}>
              {availabilityLabel}
            </Text>
          </View>
        </View>

        {selected ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.primaryMuted,
            }}
          >
            <CheckCircle2 size={14} color={theme.colors.primary} />
            <Text style={[theme.typography.statusLabel, { color: theme.colors.primary }]}>
              {t('dashboard.methods.selectedBadge')}
            </Text>
          </View>
        ) : null}
      </View>

      <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
        {description}
      </Text>

      {footer}
    </AnimatedPressable>
  );
}

export function ConnectionMethodSelector({
  preferredTransport,
  activeTransport,
  isConnected,
  transportStatuses,
  bluetoothCapabilities,
  onSelectTransport,
  onRequestBluetoothPermissions,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const statusById = {};
  for (const item of transportStatuses || []) {
    statusById[item.id] = item;
  }

  const getAvailabilityUi = (statusCode) => {
    switch (statusCode) {
      case TRANSPORT_AVAILABILITY.CONNECTED:
        return { label: t('dashboard.methods.availabilityConnected'), color: theme.colors.success };
      case TRANSPORT_AVAILABILITY.READY:
        return { label: t('dashboard.methods.availabilityReady'), color: theme.colors.primary };
      case TRANSPORT_AVAILABILITY.NOT_AVAILABLE:
        return { label: t('dashboard.methods.availabilityNotAvailable'), color: theme.colors.warning };
      case TRANSPORT_AVAILABILITY.NOT_CONFIGURED:
      default:
        return { label: t('dashboard.methods.availabilityNotConfigured'), color: theme.colors.secondaryText };
    }
  };

  const btNeedsPermission =
    bluetoothCapabilities?.runtimeSupported &&
    bluetoothCapabilities?.permissionState !== BLE_PERMISSION_STATES.GRANTED;

  const methods = [
    {
      id: TRANSPORT_TYPES.WIFI,
      title: t('dashboard.methods.wifiName'),
      description: t('dashboard.methods.wifiDesc'),
      Icon: Wifi,
      iconColor: theme.colors.primary,
    },
    {
      id: TRANSPORT_TYPES.BLUETOOTH,
      title: t('dashboard.methods.bluetoothName'),
      description: t('dashboard.methods.bluetoothDesc'),
      Icon: Bluetooth,
      iconColor: theme.colors.secondary,
    },
    {
      id: TRANSPORT_TYPES.AUTO,
      title: t('dashboard.methods.autoName'),
      description: t('dashboard.methods.autoDesc'),
      Icon: Sparkles,
      iconColor: theme.colors.success,
    },
  ];

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SectionHeader
        title={t('dashboard.methodsTitle')}
        subtitle={
          isConnected
            ? t('dashboard.methodsSwitchSubtitle')
            : t('dashboard.methodsSubtitle')
        }
      />

      <View style={{ gap: theme.spacing.sm }}>
        {methods.map(({ id, title, description, Icon, iconColor }) => {
          const info = statusById[id];
          const avail = getAvailabilityUi(info?.availabilityStatus);
          const isSelected = isConnected
            ? activeTransport === id
            : preferredTransport === id;

          const btFooter =
            id === TRANSPORT_TYPES.BLUETOOTH && btNeedsPermission && onRequestBluetoothPermissions ? (
              <View style={{ paddingTop: 4, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <ShieldAlert size={14} color={theme.colors.warning} />
                  <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
                    {t('dashboard.methods.bluetoothPermissionExplanation')}
                  </Text>
                </View>
                <OutlineButton
                  size="sm"
                  label={t('dashboard.methods.allowBluetoothBtn')}
                  onPress={onRequestBluetoothPermissions}
                />
              </View>
            ) : null;

          return (
            <MethodOptionCard
              key={id}
              title={title}
              description={description}
              availabilityLabel={`${avail.label} • ${info ? t(info.reasonKey) : ''}`}
              availabilityColor={avail.color}
              icon={<Icon size={20} color={iconColor} />}
              selected={isSelected}
              onPress={() => onSelectTransport(id)}
              footer={btFooter}
            />
          );
        })}
      </View>
    </View>
  );
}
