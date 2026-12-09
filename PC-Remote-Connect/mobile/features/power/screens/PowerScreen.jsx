import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { Lock, Moon, Power, RotateCcw, ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConfirmationDialog,
  ConnectionBadge,
  DangerButton,
  ErrorState,
  GlassCard,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  StandardCard,
} from '../../../components';
import { defaultPowerControlService } from '../services/PowerControlService';

const POWER_ACTIONS = [
  {
    id: 'lock',
    destructive: false,
    Icon: Lock,
    titleKey: 'power.actions.lockTitle',
    descKey: 'power.actions.lockDesc',
    confirmKey: 'power.confirm.lockMessage',
    run: () => defaultPowerControlService.lockPc(true),
  },
  {
    id: 'sleep',
    destructive: false,
    Icon: Moon,
    titleKey: 'power.actions.sleepTitle',
    descKey: 'power.actions.sleepDesc',
    confirmKey: 'power.confirm.sleepMessage',
    run: () => defaultPowerControlService.sleepPc(true),
  },
  {
    id: 'restart',
    destructive: true,
    Icon: RotateCcw,
    titleKey: 'power.actions.restartTitle',
    descKey: 'power.actions.restartDesc',
    confirmKey: 'power.confirm.restartMessage',
    run: () => defaultPowerControlService.restartPc(true),
  },
  {
    id: 'shutdown',
    destructive: true,
    Icon: Power,
    titleKey: 'power.actions.shutdownTitle',
    descKey: 'power.actions.shutdownDesc',
    confirmKey: 'power.confirm.shutdownMessage',
    run: () => defaultPowerControlService.shutdownPc(true),
  },
];

export function PowerScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const [pendingAction, setPendingAction] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const handleConfirm = async () => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;

    const res = await action.run();
    if (res.ok) {
      setFeedback({ ok: true, message: res.message || t('power.executedSuccess') });
    } else {
      setFeedback({ ok: false, message: res.message || t('power.errors.failed') });
    }
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('power.title')}
        subtitle={t('power.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldAlert size={18} color={theme.colors.warning} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('power.securityNotice')}
          </Text>
        </View>
      </GlassCard>

      {!isConnected ? (
        <ErrorState
          title={t('power.notConnectedTitle')}
          description={t('power.notConnectedDesc')}
        />
      ) : null}

      {feedback ? (
        <StandardCard style={{ borderColor: feedback.ok ? theme.colors.success : theme.colors.error }}>
          <Text
            style={[
              theme.typography.bodySmall,
              { color: feedback.ok ? theme.colors.success : theme.colors.error },
            ]}
          >
            {feedback.message}
          </Text>
        </StandardCard>
      ) : null}

      <View style={{ gap: 12 }}>
        {POWER_ACTIONS.map((action) => {
          const IconComponent = action.Icon;
          return (
            <StandardCard key={action.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <IconComponent
                  size={20}
                  color={action.destructive ? theme.colors.error : theme.colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
                    {t(action.titleKey)}
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                    {t(action.descKey)}
                  </Text>
                </View>
              </View>

              {action.destructive ? (
                <DangerButton
                  label={t(action.titleKey)}
                  disabled={!isConnected}
                  onPress={() => setPendingAction(action)}
                />
              ) : action.id === 'lock' ? (
                <PrimaryButton
                  label={t(action.titleKey)}
                  disabled={!isConnected}
                  onPress={() => setPendingAction(action)}
                />
              ) : (
                <OutlineButton
                  label={t(action.titleKey)}
                  disabled={!isConnected}
                  onPress={() => setPendingAction(action)}
                />
              )}
            </StandardCard>
          );
        })}
      </View>

      <ConfirmationDialog
        visible={Boolean(pendingAction)}
        title={pendingAction ? t(pendingAction.titleKey) : ''}
        message={pendingAction ? t(pendingAction.confirmKey) : ''}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        destructive={Boolean(pendingAction?.destructive)}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleConfirm}
      />
    </ScreenContainer>
  );
}
