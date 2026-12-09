import { useCallback, useEffect } from 'react';
import { useRouter } from 'expo-router';
import {
  CONNECTION_STATUS,
  MEDIA_COMMAND_TYPES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  VOICE_INTENT_TYPES,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';
import { useConnectionStore } from '../../../store/connectionStore.js';
import { useTranslation } from '../../../hooks/useTranslation.js';
import { parseVoiceCommand } from '../services/VoiceCommandParser.js';
import { defaultSpeechRecognitionService } from '../services/SpeechRecognitionService.js';
import { useVoiceStore } from '../store/voiceStore.js';

export function useVoiceControl() {
  const router = useRouter();
  const { t, locale } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const pcInfo = useConnectionStore((s) => s.pcInfo);
  const disconnect = useConnectionStore((s) => s.disconnect);

  const availability = useVoiceStore((s) => s.availability);
  const listening = useVoiceStore((s) => s.listening);
  const transcript = useVoiceStore((s) => s.transcript);
  const lastIntent = useVoiceStore((s) => s.lastIntent);
  const ttsEnabled = useVoiceStore((s) => s.ttsEnabled);
  const pendingConfirmation = useVoiceStore((s) => s.pendingConfirmation);
  const errorKey = useVoiceStore((s) => s.errorKey);
  const statusMessage = useVoiceStore((s) => s.statusMessage);
  const history = useVoiceStore((s) => s.history);

  const refreshAvailability = useVoiceStore((s) => s.refreshAvailability);
  const setListening = useVoiceStore((s) => s.setListening);
  const setTranscript = useVoiceStore((s) => s.setTranscript);
  const setTtsEnabled = useVoiceStore((s) => s.setTtsEnabled);
  const setPendingConfirmation = useVoiceStore((s) => s.setPendingConfirmation);
  const setErrorKey = useVoiceStore((s) => s.setErrorKey);
  const setStatusMessage = useVoiceStore((s) => s.setStatusMessage);
  const recordCommand = useVoiceStore((s) => s.recordCommand);
  const resetSession = useVoiceStore((s) => s.resetSession);

  useEffect(() => {
    refreshAvailability();
    return () => {
      resetSession();
    };
  }, [refreshAvailability, resetSession]);

  const speak = useCallback(
    (msg) => {
      if (!ttsEnabled || !msg) return;
      defaultSpeechRecognitionService.speakFeedback(msg, locale === 'am' ? 'am-ET' : 'en-US');
    },
    [locale, ttsEnabled]
  );

  const runAllowlistedIntent = useCallback(
    async (intent, confirmed = false) => {
      if (intent === VOICE_INTENT_TYPES.DISCONNECT_PC && !confirmed) {
        setPendingConfirmation({
          intent,
          title: t('voice.confirmDisconnectTitle'),
          message: t('voice.confirmDisconnectMessage'),
        });
        return { ok: true, awaitingConfirmation: true };
      }

      switch (intent) {
        case VOICE_INTENT_TYPES.OPEN_HOME:
          router.push('/');
          speak(t('voice.spoken.openingHome'));
          recordCommand({ intent, label: t('tabs.home'), ok: true });
          return { ok: true };

        case VOICE_INTENT_TYPES.OPEN_TOUCHPAD:
          router.push('/touchpad');
          speak(t('voice.spoken.openingTouchpad'));
          recordCommand({ intent, label: t('tabs.touchpad'), ok: true });
          return { ok: true };

        case VOICE_INTENT_TYPES.OPEN_KEYBOARD:
          router.push('/keyboard');
          speak(t('voice.spoken.openingKeyboard'));
          recordCommand({ intent, label: t('tabs.keyboard'), ok: true });
          return { ok: true };

        case VOICE_INTENT_TYPES.OPEN_SCREEN:
          router.push('/screen');
          speak(t('voice.spoken.openingScreen'));
          recordCommand({ intent, label: t('tabs.screen'), ok: true });
          return { ok: true };

        case VOICE_INTENT_TYPES.PC_STATUS: {
          if (connectionStatus !== CONNECTION_STATUS.CONNECTED || !pcInfo) {
            setErrorKey('voice.errors.notConnected');
            speak(t('voice.errors.notConnected'));
            recordCommand({ intent, label: t('voice.statusCheck'), ok: false });
            return { ok: false };
          }
          const summary = `${pcInfo.deviceName}, CPU ${pcInfo.cpuUsage ?? '--'}%, RAM ${pcInfo.memoryUsage ?? '--'}%`;
          setStatusMessage(summary);
          speak(summary);
          recordCommand({ intent, label: summary, ok: true });
          return { ok: true };
        }

        case VOICE_INTENT_TYPES.DISCONNECT_PC:
          await disconnect();
          speak(t('voice.spoken.disconnected'));
          recordCommand({ intent, label: t('dashboard.disconnect'), ok: true });
          return { ok: true };

        default: {
          if (connectionStatus !== CONNECTION_STATUS.CONNECTED) {
            setErrorKey('voice.errors.notConnected');
            speak(t('voice.errors.notConnected'));
            recordCommand({ intent, label: intent, ok: false });
            return { ok: false };
          }

          const commandMap = {
            [VOICE_INTENT_TYPES.MEDIA_PLAY_PAUSE]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.TOGGLE,
              payload: {},
            },
            [VOICE_INTENT_TYPES.MEDIA_NEXT]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.NEXT,
              payload: {},
            },
            [VOICE_INTENT_TYPES.MEDIA_PREVIOUS]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.PREVIOUS,
              payload: {},
            },
            [VOICE_INTENT_TYPES.VOLUME_UP]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.VOLUME_UP,
              payload: {},
            },
            [VOICE_INTENT_TYPES.VOLUME_DOWN]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.VOLUME_DOWN,
              payload: {},
            },
            [VOICE_INTENT_TYPES.MUTE]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.MUTE,
              payload: {},
            },
            [VOICE_INTENT_TYPES.UNMUTE]: {
              version: PROTOCOL_VERSION,
              type: MEDIA_COMMAND_TYPES.UNMUTE,
              payload: {},
            },
            [VOICE_INTENT_TYPES.SCROLL_UP]: {
              version: PROTOCOL_VERSION,
              type: MOUSE_COMMAND_TYPES.SCROLL,
              payload: { deltaX: 0, deltaY: 120 },
            },
            [VOICE_INTENT_TYPES.SCROLL_DOWN]: {
              version: PROTOCOL_VERSION,
              type: MOUSE_COMMAND_TYPES.SCROLL,
              payload: { deltaX: 0, deltaY: -120 },
            },
          };

          const cmd = commandMap[intent];
          if (!cmd) return { ok: false };
          const res = await defaultConnectionManager.sendCommand(cmd);
          if (res.ok) {
            setErrorKey(null);
            setStatusMessage(t('voice.executed'));
            speak(t('voice.executed'));
          } else {
            setErrorKey('voice.errors.commandFailed');
          }
          recordCommand({ intent, label: intent, ok: Boolean(res.ok) });
          return res;
        }
      }
    },
    [connectionStatus, disconnect, pcInfo, recordCommand, router, setErrorKey, setPendingConfirmation, setStatusMessage, speak, t]
  );

  const handleTranscriptSubmitted = useCallback(
    async (text) => {
      setTranscript(text);
      setErrorKey(null);
      const parsed = parseVoiceCommand(text, locale);
      if (!parsed.matched || !parsed.intent) {
        setErrorKey('voice.errors.unrecognizedCommand');
        speak(t('voice.errors.unrecognizedCommand'));
        return { ok: false };
      }
      return runAllowlistedIntent(parsed.intent, false);
    },
    [locale, runAllowlistedIntent, setErrorKey, setTranscript, speak, t]
  );

  const startListening = useCallback(async () => {
    setErrorKey(null);
    setStatusMessage(null);
    const res = await defaultSpeechRecognitionService.startListening({
      lang: locale === 'am' ? 'am-ET' : 'en-US',
      onTranscript: (text, isFinal) => {
        setTranscript(text);
        if (isFinal) {
          setListening(false);
          handleTranscriptSubmitted(text).catch(() => {});
        }
      },
      onError: () => {
        setListening(false);
        setErrorKey('voice.errors.startFailed');
      },
      onEnd: () => {
        setListening(false);
      },
    });

    if (res.ok) {
      setListening(true);
    } else {
      setListening(false);
      setErrorKey(res.reasonKey || 'voice.errors.startFailed');
    }
    return res;
  }, [handleTranscriptSubmitted, locale, setErrorKey, setListening, setStatusMessage, setTranscript]);

  const stopListening = useCallback(() => {
    defaultSpeechRecognitionService.stopListening();
    setListening(false);
  }, [setListening]);

  const confirmPendingAction = useCallback(async () => {
    const pending = pendingConfirmation;
    setPendingConfirmation(null);
    if (!pending?.intent) return;
    await runAllowlistedIntent(pending.intent, true);
  }, [pendingConfirmation, runAllowlistedIntent, setPendingConfirmation]);

  return {
    availability,
    listening,
    transcript,
    lastIntent,
    ttsEnabled,
    pendingConfirmation,
    errorKey,
    statusMessage,
    history,
    isConnected: connectionStatus === CONNECTION_STATUS.CONNECTED,
    setTtsEnabled,
    startListening,
    stopListening,
    handleTranscriptSubmitted,
    runAllowlistedIntent,
    confirmPendingAction,
    dismissPendingAction: () => setPendingConfirmation(null),
  };
}
