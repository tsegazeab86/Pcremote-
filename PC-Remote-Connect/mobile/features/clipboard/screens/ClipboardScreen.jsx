import React from 'react';
import { Text, View } from 'react-native';
import { CONNECTION_STATUS, MAX_CLIPBOARD_TEXT_LENGTH } from '@pc-remote-connect/shared';
import { ArrowDownToLine, ArrowUpFromLine, Clipboard, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConnectionBadge,
  CustomSwitch,
  ErrorState,
  GlassCard,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  StandardCard,
  TextInputField,
} from '../../../components';
import { useClipboardStore } from '../store/clipboardStore';

export function ClipboardScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const syncEnabled = useClipboardStore((s) => s.syncEnabled);
  const previewText = useClipboardStore((s) => s.previewText);
  const lastDirection = useClipboardStore((s) => s.lastDirection);
  const lastSyncedAt = useClipboardStore((s) => s.lastSyncedAt);
  const isSyncing = useClipboardStore((s) => s.isSyncing);
  const truncated = useClipboardStore((s) => s.truncated);
  const error = useClipboardStore((s) => s.error);

  const setSyncEnabled = useClipboardStore((s) => s.setSyncEnabled);
  const setPreviewText = useClipboardStore((s) => s.setPreviewText);
  const clearPreview = useClipboardStore((s) => s.clearPreview);
  const loadLocalClipboard = useClipboardStore((s) => s.loadLocalClipboard);
  const pushToPC = useClipboardStore((s) => s.pushToPC);
  const pullFromPC = useClipboardStore((s) => s.pullFromPC);

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('clipboard.title')}
        subtitle={t('clipboard.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('clipboard.privacyNotice')}
          </Text>
        </View>
      </GlassCard>

      {!isConnected ? (
        <ErrorState
          title={t('clipboard.notConnectedTitle')}
          description={t('clipboard.notConnectedDesc')}
        />
      ) : null}

      <StandardCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={[theme.typography.body, { color: theme.colors.mainText }]}>
              {t('clipboard.enableToggleTitle')}
            </Text>
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
              {t('clipboard.enableToggleDesc')}
            </Text>
          </View>
          <CustomSwitch
            value={syncEnabled}
            onValueChange={setSyncEnabled}
            accessibilityLabel={t('clipboard.enableToggleTitle')}
          />
        </View>
      </StandardCard>

      <StandardCard style={{ gap: 12 }}>
        <TextInputField
          label={t('clipboard.previewLabel')}
          placeholder={t('clipboard.previewPlaceholder')}
          value={previewText}
          onChangeText={(txt) => setPreviewText(txt.slice(0, MAX_CLIPBOARD_TEXT_LENGTH))}
          multiline
          helperText={`${previewText.length} / ${MAX_CLIPBOARD_TEXT_LENGTH}`}
        />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label={t('clipboard.loadPhoneButton')}
              icon={<Clipboard size={16} color={theme.colors.mainText} />}
              onPress={loadLocalClipboard}
              size="sm"
            />
          </View>
          <OutlineButton
            label={t('clipboard.clearPreview')}
            icon={<Trash2 size={16} color={theme.colors.primary} />}
            onPress={clearPreview}
            size="sm"
          />
        </View>

        {truncated ? (
          <Text style={[theme.typography.caption, { color: theme.colors.warning }]}>
            {t('clipboard.truncatedNotice')}
          </Text>
        ) : null}

        {lastSyncedAt ? (
          <Text style={[theme.typography.caption, { color: theme.colors.success }]}>
            {`${lastDirection === 'phoneToPc' ? t('clipboard.sentToPc') : t('clipboard.receivedFromPc')} • ${new Date(lastSyncedAt).toLocaleTimeString()}`}
          </Text>
        ) : null}

        {error ? (
          <Text style={[theme.typography.bodySmall, { color: theme.colors.error }]}>
            {error.startsWith('clipboard.') ? t(error) : error}
          </Text>
        ) : null}
      </StandardCard>

      <View style={{ gap: 10 }}>
        <PrimaryButton
          label={t('clipboard.sendToPcButton')}
          icon={<ArrowUpFromLine size={18} color="#FFFFFF" />}
          disabled={!isConnected || !syncEnabled || isSyncing}
          loading={isSyncing}
          onPress={() => pushToPC(previewText || undefined)}
        />
        <SecondaryButton
          label={t('clipboard.getFromPcButton')}
          icon={<ArrowDownToLine size={18} color={theme.colors.mainText} />}
          disabled={!isConnected || !syncEnabled || isSyncing}
          onPress={pullFromPC}
        />
      </View>
    </ScreenContainer>
  );
}
