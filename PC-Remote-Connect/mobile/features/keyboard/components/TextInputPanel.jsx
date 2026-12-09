import React from 'react';
import { Text, View } from 'react-native';
import { Keyboard as KeyboardIcon, Send, Trash2, Lock } from 'lucide-react-native';
import { MAX_KEYBOARD_TEXT_LENGTH } from '@pc-remote-connect/shared';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  GlassCard,
  TextInputField,
  PrimaryButton,
  SecondaryButton,
} from '../../../components';

export function TextInputPanel({
  draftText,
  validationError,
  isSending,
  onChangeText,
  onSend,
  onClear,
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const charCount = draftText.length;
  const isOverLimit = charCount > MAX_KEYBOARD_TEXT_LENGTH;
  const isEmpty = charCount === 0;

  return (
    <GlassCard>
      <View style={{ gap: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[theme.typography.h3, { color: theme.colors.mainText, flex: 1 }]}>
            {t('keyboard.textMode.label')}
          </Text>
          <Text
            style={[
              theme.typography.caption,
              {
                color: isOverLimit ? theme.colors.error : theme.colors.secondaryText,
                fontWeight: isOverLimit ? '700' : '500',
              },
            ]}
          >
            {charCount} / {MAX_KEYBOARD_TEXT_LENGTH} {t('keyboard.textMode.characterCount')}
          </Text>
        </View>

        <TextInputField
          value={draftText}
          onChangeText={onChangeText}
          placeholder={t('keyboard.textMode.placeholder')}
          multiline
          autoCapitalize="sentences"
          error={validationError ? t(validationError) : null}
          helperText={!validationError ? t('keyboard.textMode.draftPreservedHint') : null}
          leftIcon={<KeyboardIcon size={18} color={theme.colors.secondaryText} style={{ marginTop: 12 }} />}
        />

        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label={t('keyboard.textMode.sendButton')}
              icon={<Send size={16} color={theme.colors.onPrimary} />}
              onPress={onSend}
              loading={isSending}
              disabled={isEmpty || isOverLimit || isSending}
            />
          </View>
          <SecondaryButton
            label={t('keyboard.textMode.clearButton')}
            icon={<Trash2 size={16} color={theme.colors.mainText} />}
            onPress={onClear}
            disabled={isEmpty || isSending}
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Lock size={13} color={theme.colors.secondaryText} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('keyboard.textMode.privacyNote')}
          </Text>
        </View>
      </View>
    </GlassCard>
  );
}
