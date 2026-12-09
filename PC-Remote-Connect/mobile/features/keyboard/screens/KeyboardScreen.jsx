import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Settings, WifiOff } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  ScreenContainer,
  AppHeader,
  IconButton,
  ConfirmationDialog,
} from '../../../components';
import { KEYBOARD_MODES } from '../store/keyboardStore';
import { useKeyboardController } from '../hooks/useKeyboardController';
import { KeyboardModeSelector } from '../components/KeyboardModeSelector';
import { InputStatusBanner } from '../components/InputStatusBanner';
import { TextInputPanel } from '../components/TextInputPanel';
import { SpecialKeysPanel } from '../components/SpecialKeysPanel';
import { ShortcutsPanel } from '../components/ShortcutsPanel';

export function KeyboardScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const ctrl = useKeyboardController();

  return (
    <ScreenContainer>
      <AppHeader
        title={t('keyboard.title')}
        subtitle={
          ctrl.isConnected && ctrl.pcInfo?.deviceName
            ? `${ctrl.pcInfo.deviceName} • ${ctrl.activeTransport || ''}`
            : t('keyboard.subtitle')
        }
        rightElement={
          <IconButton
            icon={<Settings size={20} color={theme.colors.mainText} />}
            onPress={() => router.push('/more/settings')}
            accessibilityLabel={t('nav.settings')}
          />
        }
      />

      {!ctrl.isConnected ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.warningMuted,
            borderWidth: 1,
            borderColor: theme.colors.warning,
          }}
        >
          <WifiOff size={16} color={theme.colors.warning} />
          <Text style={[theme.typography.caption, { color: theme.colors.mainText, flex: 1 }]}>
            {t('keyboard.disconnectedBanner')}
          </Text>
        </View>
      ) : null}

      <KeyboardModeSelector mode={ctrl.mode} onChange={ctrl.setMode} />

      <InputStatusBanner
        isConnected={ctrl.isConnected}
        pendingCommand={ctrl.pendingCommand}
        lastCommandStatus={ctrl.lastCommandStatus}
        selectedModifiers={ctrl.selectedModifiers}
      />

      {ctrl.mode === KEYBOARD_MODES.TEXT ? (
        <TextInputPanel
          draftText={ctrl.draftText}
          validationError={ctrl.validationError}
          isSending={ctrl.pendingCommand === 'keyboard.text'}
          onChangeText={ctrl.handleDraftChange}
          onSend={ctrl.handleSendText}
          onClear={ctrl.handleClearText}
        />
      ) : null}

      {ctrl.mode === KEYBOARD_MODES.SPECIAL ? (
        <SpecialKeysPanel
          selectedModifiers={ctrl.selectedModifiers}
          onToggleModifier={ctrl.handleToggleModifier}
          onClearModifiers={ctrl.handleClearModifiers}
          onSendKey={ctrl.handleSendSpecialKey}
        />
      ) : null}

      {ctrl.mode === KEYBOARD_MODES.SHORTCUTS ? (
        <ShortcutsPanel onPressShortcut={ctrl.handlePressShortcut} />
      ) : null}

      <ConfirmationDialog
        visible={Boolean(ctrl.pendingShortcutConfirm)}
        title={t('keyboard.confirmShortcut.title')}
        message={t('keyboard.confirmShortcut.closeWindowMessage')}
        confirmLabel={t('keyboard.confirmShortcut.confirmButton')}
        destructive
        onConfirm={ctrl.confirmPendingShortcut}
        onCancel={ctrl.cancelPendingShortcut}
      />
    </ScreenContainer>
  );
}
