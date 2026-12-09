import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCw,
  ShieldCheck,
  X,
} from 'lucide-react-native';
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
  SectionHeader,
  SecondaryButton,
  StandardCard,
} from '../../../components';
import { defaultBrowserService } from '../services/BrowserService';

export function BrowserScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const [closeConfirmVisible, setCloseConfirmVisible] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const runAction = async (fn, label) => {
    setFeedback(null);
    const res = await fn();
    if (res.ok) {
      setFeedback({ ok: true, message: `${t('browser.sentPrefix')}: ${label}` });
    } else {
      setFeedback({ ok: false, message: res.message || t('browser.errors.commandFailed') });
    }
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('browser.title')}
        subtitle={t('browser.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('browser.privacyNotice')}
          </Text>
        </View>
      </GlassCard>

      {!isConnected ? (
        <ErrorState
          title={t('browser.notConnectedTitle')}
          description={t('browser.notConnectedDesc')}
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

      <SectionHeader title={t('browser.navigationSection')} />
      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('browser.back')}
              icon={<ArrowLeft size={18} color={theme.colors.mainText} />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.back(), t('browser.back'))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('browser.forward')}
              icon={<ArrowRight size={18} color={theme.colors.mainText} />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.forward(), t('browser.forward'))}
            />
          </View>
        </View>

        <PrimaryButton
          label={t('browser.refresh')}
          icon={<RotateCw size={18} color="#FFFFFF" />}
          disabled={!isConnected}
          onPress={() => runAction(() => defaultBrowserService.refresh(), t('browser.refresh'))}
        />
      </StandardCard>

      <SectionHeader title={t('browser.scrollSection')} />
      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <OutlineButton
              label={t('browser.scrollUp')}
              icon={<ArrowUp size={18} color={theme.colors.primary} />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.scrollUp(), t('browser.scrollUp'))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <OutlineButton
              label={t('browser.scrollDown')}
              icon={<ArrowDown size={18} color={theme.colors.primary} />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.scrollDown(), t('browser.scrollDown'))}
            />
          </View>
        </View>
      </StandardCard>

      <SectionHeader title={t('browser.tabsSection')} />
      <StandardCard style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('browser.prevTab')}
              icon={<ChevronLeft size={18} color={theme.colors.mainText} />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.prevTab(), t('browser.prevTab'))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('browser.nextTab')}
              icon={<ChevronRight size={18} color={theme.colors.mainText} />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.nextTab(), t('browser.nextTab'))}
            />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label={t('browser.newTab')}
              icon={<Plus size={18} color="#FFFFFF" />}
              disabled={!isConnected}
              onPress={() => runAction(() => defaultBrowserService.newTab(), t('browser.newTab'))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <DangerButton
              label={t('browser.closeTab')}
              icon={<X size={18} color="#FFFFFF" />}
              disabled={!isConnected}
              onPress={() => setCloseConfirmVisible(true)}
            />
          </View>
        </View>
      </StandardCard>

      <ConfirmationDialog
        visible={closeConfirmVisible}
        title={t('browser.confirmCloseTitle')}
        message={t('browser.confirmCloseMessage')}
        confirmLabel={t('browser.closeTab')}
        cancelLabel={t('common.cancel')}
        destructive
        onCancel={() => setCloseConfirmVisible(false)}
        onConfirm={() => {
          setCloseConfirmVisible(false);
          runAction(() => defaultBrowserService.closeTab(true), t('browser.closeTab'));
        }}
      />
    </ScreenContainer>
  );
}
