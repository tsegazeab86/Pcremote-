import React from 'react';
import { Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info, ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { StandardCard } from '../../../components';

export function InputStatusBanner({
  isConnected,
  pendingCommand,
  lastCommandStatus,
  selectedModifiers,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  let badgeColor = theme.colors.secondaryText;
  let bgColor = theme.colors.surface;
  let icon = <Info size={16} color={theme.colors.primary} />;
  let primaryText = t('keyboard.status.idle');
  let detailText = null;

  if (pendingCommand) {
    badgeColor = theme.colors.primary;
    bgColor = theme.colors.primaryMuted;
    icon = <Info size={16} color={theme.colors.primary} />;
    primaryText = t('keyboard.status.sending');
  } else if (lastCommandStatus) {
    const labelText = lastCommandStatus.label?.includes('.')
      ? t(lastCommandStatus.label)
      : lastCommandStatus.label;

    if (lastCommandStatus.ok && lastCommandStatus.delivered) {
      badgeColor = theme.colors.success;
      bgColor = theme.colors.successMuted;
      icon = <CheckCircle2 size={16} color={theme.colors.success} />;
      primaryText = `${labelText} — ${t('keyboard.status.delivered')}`;
    } else {
      badgeColor = isConnected ? theme.colors.error : theme.colors.warning;
      bgColor = isConnected ? theme.colors.errorMuted : theme.colors.warningMuted;
      icon = isConnected ? (
        <AlertCircle size={16} color={theme.colors.error} />
      ) : (
        <ShieldAlert size={16} color={theme.colors.warning} />
      );
      primaryText = `${labelText} — ${t('keyboard.status.blocked')}`;
      if (lastCommandStatus.messageKey) {
        detailText = t(lastCommandStatus.messageKey);
      }
    }
  }

  return (
    <StandardCard style={{ padding: 12, backgroundColor: bgColor, borderColor: badgeColor }}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            {icon}
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText, fontWeight: '600', flex: 1 }]}>
              {primaryText}
            </Text>
          </View>
          {selectedModifiers.length > 0 ? (
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: theme.radius.full,
                backgroundColor: theme.colors.primaryMuted,
                borderWidth: 1,
                borderColor: theme.colors.primary,
              }}
            >
              <Text style={[theme.typography.caption, { color: theme.colors.primary, fontWeight: '700' }]}>
                {selectedModifiers.map((m) => m.toUpperCase()).join(' + ')}
              </Text>
            </View>
          ) : null}
        </View>
        {detailText ? (
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {detailText}
          </Text>
        ) : null}
      </View>
    </StandardCard>
  );
}
