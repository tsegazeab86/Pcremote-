import React from 'react';
import { Text, View } from 'react-native';
import { ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { SectionHeader, GlassCard, Divider } from '../../../components';

export function SecurityStatusCard({ securityStatus }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const isTrusted = Boolean(securityStatus?.trusted);
  const hasSession = Boolean(securityStatus?.activeSession);
  const isPaired = Boolean(securityStatus?.paired);

  const items = [
    {
      label: t('dashboard.security.trustedDevice'),
      value: isTrusted ? t('dashboard.security.trustedYes') : t('dashboard.security.trustedNo'),
      active: isTrusted,
    },
    {
      label: t('dashboard.security.activeSession'),
      value: hasSession ? t('dashboard.security.sessionActive') : t('dashboard.security.sessionInactive'),
      active: hasSession,
    },
    {
      label: t('dashboard.security.pairingStatus'),
      value: isPaired ? t('dashboard.security.pairingComplete') : t('dashboard.security.pairingSetupNeeded'),
      active: isPaired,
    },
  ];

  return (
    <View style={{ gap: theme.spacing.md }}>
      <SectionHeader
        title={t('dashboard.securityTitle')}
        subtitle={t('dashboard.securitySubtitle')}
      />

      <GlassCard>
        <View style={{ gap: theme.spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            {isTrusted && hasSession ? (
              <ShieldCheck size={20} color={theme.colors.success} />
            ) : (
              <ShieldAlert size={20} color={theme.colors.warning} />
            )}
            <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText, flex: 1 }]}>
              {t('dashboard.security.infoNotice')}
            </Text>
          </View>

          {items.map((item, idx) => (
            <React.Fragment key={item.label}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
                  {item.label}
                </Text>
                <Text
                  style={[
                    theme.typography.bodySmall,
                    {
                      color: item.active ? theme.colors.success : theme.colors.warning,
                      fontWeight: '600',
                    },
                  ]}
                >
                  {item.value}
                </Text>
              </View>
              {idx < items.length - 1 ? <Divider verticalSpace={2} /> : null}
            </React.Fragment>
          ))}
        </View>
      </GlassCard>
    </View>
  );
}
