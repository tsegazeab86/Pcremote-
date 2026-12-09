import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Mic, MicOff, ShieldAlert, ShieldCheck, Volume2 } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConfirmationDialog,
  ConnectionBadge,
  CustomSwitch,
  EmptyState,
  GlassCard,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  StandardCard,
  TextInputField,
} from '../../../components';
import { useVoiceControl } from '../hooks/useVoiceControl';
import { VOICE_SUPPORTED_COMMANDS } from '../services/VoiceCommandParser';

export function VoiceControlScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const [manualText, setManualText] = useState('');

  const {
    availability,
    listening,
    transcript,
    lastIntent,
    ttsEnabled,
    pendingConfirmation,
    errorKey,
    statusMessage,
    history,
    isConnected,
    setTtsEnabled,
    startListening,
    stopListening,
    handleTranscriptSubmitted,
    confirmPendingAction,
    dismissPendingAction,
  } = useVoiceControl();

  const onToggleMic = () => {
    if (listening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const onRunManualPhrase = () => {
    const trimmed = manualText.trim();
    if (!trimmed) return;
    handleTranscriptSubmitted(trimmed);
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('voice.title')}
        subtitle={t('voice.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('voice.privacyNotice')}
          </Text>
        </View>
      </GlassCard>

      {!availability?.available ? (
        <StandardCard style={{ borderColor: theme.colors.warning }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={20} color={theme.colors.warning} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
                {t('voice.unavailableTitle')}
              </Text>
              <Text style={[theme.typography.bodySmall, { color: theme.colors.secondaryText }]}>
                {t(availability?.reasonKey || 'voice.errors.devBuildRequired')}
              </Text>
            </View>
          </View>
        </StandardCard>
      ) : null}

      <StandardCard style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
        <Pressable
          onPress={onToggleMic}
          accessibilityRole="button"
          accessibilityLabel={listening ? t('voice.stopListening') : t('voice.startListening')}
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: listening ? theme.colors.error : theme.colors.primary,
          }}
        >
          {listening ? <MicOff size={34} color="#FFFFFF" /> : <Mic size={34} color="#FFFFFF" />}
        </Pressable>

        <Text style={[theme.typography.h3, { color: theme.colors.mainText }]}>
          {listening ? t('voice.listeningNow') : t('voice.tapToSpeak')}
        </Text>

        {transcript ? (
          <View
            style={{
              width: '100%',
              padding: 12,
              borderRadius: theme.radius.md,
              backgroundColor: theme.colors.elevated,
            }}
          >
            <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
              {t('voice.recognizedPhrase')}
            </Text>
            <Text style={[theme.typography.body, { color: theme.colors.mainText, marginTop: 4 }]}>
              {transcript}
            </Text>
            {lastIntent ? (
              <Text style={[theme.typography.caption, { color: theme.colors.success, marginTop: 4 }]}>
                {`${t('voice.matchedIntent')}: ${lastIntent}`}
              </Text>
            ) : null}
          </View>
        ) : null}

        {statusMessage ? (
          <Text style={[theme.typography.bodySmall, { color: theme.colors.success }]}>
            {statusMessage}
          </Text>
        ) : null}

        {errorKey ? (
          <Text style={[theme.typography.bodySmall, { color: theme.colors.error, textAlign: 'center' }]}>
            {t(errorKey)}
          </Text>
        ) : null}
      </StandardCard>

      <StandardCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <Volume2 size={18} color={theme.colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[theme.typography.body, { color: theme.colors.mainText }]}>
                {t('voice.ttsLabel')}
              </Text>
              <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                {t('voice.ttsDesc')}
              </Text>
            </View>
          </View>
          <CustomSwitch
            value={ttsEnabled}
            onValueChange={setTtsEnabled}
            accessibilityLabel={t('voice.ttsLabel')}
          />
        </View>
      </StandardCard>

      <SectionHeader title={t('voice.manualTestTitle')} />
      <StandardCard style={{ gap: 12 }}>
        <TextInputField
          label={t('voice.manualInputLabel')}
          placeholder={t('voice.manualInputPlaceholder')}
          value={manualText}
          onChangeText={setManualText}
        />
        <PrimaryButton label={t('voice.executePhrase')} onPress={onRunManualPhrase} />
        {!isConnected ? (
          <Text style={[theme.typography.caption, { color: theme.colors.warning }]}>
            {t('voice.connectionNote')}
          </Text>
        ) : null}
      </StandardCard>

      <SectionHeader title={t('voice.supportedCommandsTitle')} />
      <StandardCard style={{ gap: 8 }}>
        {VOICE_SUPPORTED_COMMANDS.map((cmd) => (
          <Pressable
            key={cmd}
            onPress={() => handleTranscriptSubmitted(cmd)}
            style={{
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.elevated,
            }}
          >
            <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
              {cmd}
            </Text>
          </Pressable>
        ))}
      </StandardCard>

      <SectionHeader title={t('voice.recentTitle')} />
      {history.length === 0 ? (
        <EmptyState
          title={t('voice.emptyHistoryTitle')}
          description={t('voice.emptyHistoryDesc')}
        />
      ) : (
        <StandardCard style={{ gap: 8 }}>
          {history.map((item, idx) => (
            <View
              key={`${item.timestamp}-${idx}`}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 6,
                borderBottomWidth: idx === history.length - 1 ? 0 : 1,
                borderBottomColor: theme.colors.border,
              }}
            >
              <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]}>
                {item.label}
              </Text>
              <Text
                style={[
                  theme.typography.caption,
                  { color: item.ok ? theme.colors.success : theme.colors.error },
                ]}
              >
                {item.ok ? t('common.ok') : t('voice.failed')}
              </Text>
            </View>
          ))}
        </StandardCard>
      )}

      <ConfirmationDialog
        visible={Boolean(pendingConfirmation)}
        title={pendingConfirmation?.title || t('common.confirm')}
        message={pendingConfirmation?.message || ''}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={confirmPendingAction}
        onCancel={dismissPendingAction}
      />
    </ScreenContainer>
  );
}
