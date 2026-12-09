import { useCallback, useEffect, useState } from 'react';
import { CONNECTION_STATUS, MAX_KEYBOARD_TEXT_LENGTH } from '@pc-remote-connect/shared';
import { useConnectionStore } from '../../../store/connectionStore';
import { usePreferencesStore } from '../../../store/usePreferencesStore';
import { triggerHaptic } from '../../../services/haptics';
import { defaultKeyboardCommandService } from '../services/KeyboardCommandService';
import { useKeyboardStore } from '../store/keyboardStore';

export function useKeyboardController() {
  const connectionStatus = useConnectionStore((state) => state.connectionStatus);
  const activeTransport = useConnectionStore((state) => state.activeTransport);
  const pcInfo = useConnectionStore((state) => state.pcInfo);
  const hapticsEnabled = usePreferencesStore((state) => state.hapticsEnabled);

  const mode = useKeyboardStore((state) => state.mode);
  const draftText = useKeyboardStore((state) => state.draftText);
  const selectedModifiers = useKeyboardStore((state) => state.selectedModifiers);
  const pendingCommand = useKeyboardStore((state) => state.pendingCommand);
  const lastCommandStatus = useKeyboardStore((state) => state.lastCommandStatus);
  const validationError = useKeyboardStore((state) => state.validationError);

  const setMode = useKeyboardStore((state) => state.setMode);
  const setDraftText = useKeyboardStore((state) => state.setDraftText);
  const clearDraftText = useKeyboardStore((state) => state.clearDraftText);
  const toggleModifierStore = useKeyboardStore((state) => state.toggleModifier);
  const clearModifiersStore = useKeyboardStore((state) => state.clearModifiers);
  const setPendingCommand = useKeyboardStore((state) => state.setPendingCommand);
  const setLastCommandStatus = useKeyboardStore((state) => state.setLastCommandStatus);
  const setValidationError = useKeyboardStore((state) => state.setValidationError);

  const [pendingShortcutConfirm, setPendingShortcutConfirm] = useState(null);

  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  // Release any held modifiers safely if the connection drops.
  useEffect(() => {
    if (!isConnected && useKeyboardStore.getState().selectedModifiers.length > 0) {
      useKeyboardStore.getState().clearModifiers();
    }
  }, [isConnected]);

  // Release held modifiers safely on unmount.
  useEffect(() => {
    return () => {
      const held = useKeyboardStore.getState().selectedModifiers;
      if (held.length > 0) {
        useKeyboardStore.getState().clearModifiers();
        if (useConnectionStore.getState().connectionStatus === CONNECTION_STATUS.CONNECTED) {
          defaultKeyboardCommandService.releaseAll().catch(() => {});
        }
      }
    };
  }, []);

  const recordOutcome = useCallback(
    (label, res) => {
      setLastCommandStatus({
        ok: Boolean(res?.ok),
        delivered: Boolean(res?.delivered),
        label,
        code: res?.code || null,
        messageKey: res?.messageKey || null,
        timestamp: Date.now(),
      });
    },
    [setLastCommandStatus]
  );

  const handleDraftChange = useCallback(
    (text) => {
      setDraftText(text);
      if (text.length > MAX_KEYBOARD_TEXT_LENGTH) {
        setValidationError('keyboard.errors.textTooLong');
      }
    },
    [setDraftText, setValidationError]
  );

  const handleSendText = useCallback(async () => {
    const currentText = useKeyboardStore.getState().draftText;
    if (!currentText || currentText.length === 0) {
      setValidationError('keyboard.errors.emptyText');
      triggerHaptic('warning', hapticsEnabled);
      return { ok: false, delivered: false };
    }

    if (currentText.length > MAX_KEYBOARD_TEXT_LENGTH) {
      setValidationError('keyboard.errors.textTooLong');
      triggerHaptic('error', hapticsEnabled);
      return { ok: false, delivered: false };
    }

    setValidationError(null);
    setPendingCommand('keyboard.text');
    triggerHaptic('light', hapticsEnabled);

    const res = await defaultKeyboardCommandService.sendText(currentText);
    setPendingCommand(null);
    recordOutcome('keyboard.actions.sendText', res);

    // Clear typed draft ONLY after verified delivery acknowledgment.
    if (res.ok && res.delivered) {
      clearDraftText();
      triggerHaptic('success', hapticsEnabled);
    } else {
      triggerHaptic('warning', hapticsEnabled);
    }

    return res;
  }, [clearDraftText, hapticsEnabled, recordOutcome, setPendingCommand, setValidationError]);

  const handleClearText = useCallback(() => {
    clearDraftText();
    triggerHaptic('selection', hapticsEnabled);
  }, [clearDraftText, hapticsEnabled]);

  const handleToggleModifier = useCallback(
    async (modifierKey) => {
      const wasActive = useKeyboardStore.getState().selectedModifiers.includes(modifierKey);
      toggleModifierStore(modifierKey);
      triggerHaptic('selection', hapticsEnabled);

      if (isConnected) {
        const res = wasActive
          ? await defaultKeyboardCommandService.sendKeyUp(modifierKey)
          : await defaultKeyboardCommandService.sendKeyDown(modifierKey);
        recordOutcome(modifierKey.toUpperCase(), res);
      }
    },
    [hapticsEnabled, isConnected, recordOutcome, toggleModifierStore]
  );

  const handleClearModifiers = useCallback(async () => {
    clearModifiersStore();
    triggerHaptic('selection', hapticsEnabled);

    if (isConnected) {
      const res = await defaultKeyboardCommandService.releaseAll();
      recordOutcome('keyboard.actions.releaseModifiers', res);
    }
  }, [clearModifiersStore, hapticsEnabled, isConnected, recordOutcome]);

  const handleSendSpecialKey = useCallback(
    async (keyId, displayLabel) => {
      const modifiers = useKeyboardStore.getState().selectedModifiers;
      const comboLabel =
        modifiers.length > 0
          ? `${modifiers.map((m) => m.toUpperCase()).join('+')}+${displayLabel}`
          : displayLabel;

      setPendingCommand(keyId);
      triggerHaptic('light', hapticsEnabled);

      const res = await defaultKeyboardCommandService.sendKey(keyId, modifiers);
      setPendingCommand(null);
      recordOutcome(comboLabel, res);

      if (res.ok && res.delivered) {
        if (modifiers.length > 0) {
          clearModifiersStore();
        }
        triggerHaptic('success', hapticsEnabled);
      } else {
        triggerHaptic('warning', hapticsEnabled);
      }

      return res;
    },
    [clearModifiersStore, hapticsEnabled, recordOutcome, setPendingCommand]
  );

  const executeShortcut = useCallback(
    async (shortcut) => {
      setPendingCommand(shortcut.id);
      triggerHaptic('medium', hapticsEnabled);

      const res = await defaultKeyboardCommandService.sendShortcut(shortcut.id);
      setPendingCommand(null);
      recordOutcome(shortcut.combo, res);

      if (res.ok && res.delivered) {
        triggerHaptic('success', hapticsEnabled);
      } else {
        triggerHaptic('warning', hapticsEnabled);
      }

      return res;
    },
    [hapticsEnabled, recordOutcome, setPendingCommand]
  );

  const handlePressShortcut = useCallback(
    async (shortcut) => {
      if (shortcut.requiresConfirmation) {
        setPendingShortcutConfirm(shortcut);
        triggerHaptic('warning', hapticsEnabled);
        return { ok: false, awaitingConfirmation: true };
      }
      return executeShortcut(shortcut);
    },
    [executeShortcut, hapticsEnabled]
  );

  const confirmPendingShortcut = useCallback(async () => {
    if (!pendingShortcutConfirm) return;
    const target = pendingShortcutConfirm;
    setPendingShortcutConfirm(null);
    await executeShortcut(target);
  }, [executeShortcut, pendingShortcutConfirm]);

  const cancelPendingShortcut = useCallback(() => {
    setPendingShortcutConfirm(null);
  }, []);

  return {
    isConnected,
    activeTransport,
    pcInfo,
    mode,
    draftText,
    selectedModifiers,
    pendingCommand,
    lastCommandStatus,
    validationError,
    pendingShortcutConfirm,
    setMode,
    handleDraftChange,
    handleSendText,
    handleClearText,
    handleToggleModifier,
    handleClearModifiers,
    handleSendSpecialKey,
    handlePressShortcut,
    confirmPendingShortcut,
    cancelPendingShortcut,
  };
}
