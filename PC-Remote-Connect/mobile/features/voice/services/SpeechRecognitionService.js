function getPlatformOs(overrideOs) {
  if (overrideOs) return overrideOs;
  try {
    // eslint-disable-next-line global-require
    return require('react-native').Platform?.OS || 'android';
  } catch {
    return typeof window !== 'undefined' ? 'web' : 'node';
  }
}

function loadExpoSpeech(overrideSpeech) {
  if (overrideSpeech) return overrideSpeech;
  try {
    // eslint-disable-next-line global-require
    return require('expo-speech');
  } catch {
    return null;
  }
}

function loadNativeSpeechRecognition() {
  try {
    // eslint-disable-next-line global-require
    const mod = require('expo-speech-recognition');
    if (mod?.ExpoSpeechRecognitionModule && typeof mod.ExpoSpeechRecognitionModule.start === 'function') {
      return mod;
    }
  } catch {
    // Native module not linked (e.g., Expo Go without EAS Dev Build)
  }
  return null;
}

export function createSpeechRecognitionService(options = {}) {
  const getWebRecognition = () =>
    options.WebSpeechRecognition ||
    (typeof globalThis !== 'undefined'
      ? globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition
      : null);

  let activeWebRecognition = null;
  let activeSubscriptions = [];

  function checkAvailability() {
    const os = getPlatformOs(options.platformOs);
    if (os === 'web') {
      const WebSR = getWebRecognition();
      if (WebSR) {
        return {
          available: true,
          mode: 'web_speech',
          requiresDevBuild: false,
          reasonKey: null,
        };
      }
      return {
        available: false,
        mode: 'unavailable',
        requiresDevBuild: false,
        reasonKey: 'voice.errors.browserSpeechUnavailable',
      };
    }

    const native = options.nativeModule ?? loadNativeSpeechRecognition();
    if (!native?.ExpoSpeechRecognitionModule) {
      return {
        available: false,
        mode: 'expo_go_unavailable',
        requiresDevBuild: true,
        reasonKey: 'voice.errors.devBuildRequired',
      };
    }

    const recognizedAvailable =
      typeof native.ExpoSpeechRecognitionModule.isRecognitionAvailable === 'function'
        ? native.ExpoSpeechRecognitionModule.isRecognitionAvailable()
        : true;

    return recognizedAvailable
      ? {
          available: true,
          mode: 'native_speech',
          requiresDevBuild: false,
          reasonKey: null,
        }
      : {
          available: false,
          mode: 'service_unavailable',
          requiresDevBuild: false,
          reasonKey: 'voice.errors.recognitionUnavailable',
        };
  }

  async function requestPermissions() {
    if (getPlatformOs(options.platformOs) === 'web') {
      return { granted: Boolean(getWebRecognition()), canAskAgain: false };
    }
    const native = options.nativeModule ?? loadNativeSpeechRecognition();
    if (!native?.ExpoSpeechRecognitionModule?.requestPermissionsAsync) {
      return { granted: false, canAskAgain: false, requiresDevBuild: true };
    }
    try {
      const res = await native.ExpoSpeechRecognitionModule.requestPermissionsAsync();
      return {
        granted: Boolean(res?.granted),
        canAskAgain: Boolean(res?.canAskAgain),
        requiresDevBuild: false,
      };
    } catch {
      return { granted: false, canAskAgain: false };
    }
  }

  function cleanupListeners() {
    while (activeSubscriptions.length > 0) {
      const sub = activeSubscriptions.pop();
      try {
        sub?.remove?.();
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  async function startListening({ lang = 'en-US', onTranscript, onError, onEnd }) {
    const avail = checkAvailability();
    if (!avail.available) {
      return {
        ok: false,
        reasonKey: avail.reasonKey,
        requiresDevBuild: avail.requiresDevBuild,
      };
    }

    if (getPlatformOs(options.platformOs) === 'web') {
      const WebSR = getWebRecognition();
      try {
        const recognition = new WebSR();
        recognition.lang = lang;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.onresult = (event) => {
          const result = event.results?.[event.results.length - 1];
          const text = result?.[0]?.transcript || '';
          if (text) {
            onTranscript?.(text, Boolean(result?.isFinal));
          }
        };
        recognition.onerror = (ev) => {
          onError?.(ev?.error || 'speech_error');
        };
        recognition.onend = () => {
          activeWebRecognition = null;
          onEnd?.();
        };
        activeWebRecognition = recognition;
        recognition.start();
        return { ok: true, mode: 'web_speech' };
      } catch (err) {
        return {
          ok: false,
          reasonKey: 'voice.errors.startFailed',
          message: err instanceof Error ? err.message : 'Unable to start speech recognition.',
        };
      }
    }

    const native = options.nativeModule ?? loadNativeSpeechRecognition();
    if (!native?.ExpoSpeechRecognitionModule) {
      return { ok: false, reasonKey: 'voice.errors.devBuildRequired', requiresDevBuild: true };
    }

    const perm = await requestPermissions();
    if (!perm.granted) {
      return { ok: false, reasonKey: 'voice.errors.micPermissionDenied' };
    }

    cleanupListeners();
    const mod = native.ExpoSpeechRecognitionModule;
    if (typeof mod.addListener === 'function') {
      activeSubscriptions.push(
        mod.addListener('result', (event) => {
          const first = event?.results?.[0]?.transcript || '';
          if (first) onTranscript?.(first, Boolean(event?.isFinal));
        })
      );
      activeSubscriptions.push(
        mod.addListener('error', (event) => {
          onError?.(event?.error || event?.message || 'speech_error');
        })
      );
      activeSubscriptions.push(
        mod.addListener('end', () => {
          cleanupListeners();
          onEnd?.();
        })
      );
    }

    try {
      mod.start({
        lang,
        interimResults: true,
        continuous: false,
      });
      return { ok: true, mode: 'native_speech' };
    } catch {
      cleanupListeners();
      return { ok: false, reasonKey: 'voice.errors.startFailed' };
    }
  }

  function stopListening() {
    if (activeWebRecognition) {
      try {
        activeWebRecognition.stop();
      } catch {
        // Ignore stop failure
      }
      activeWebRecognition = null;
    }

    const native = options.nativeModule ?? loadNativeSpeechRecognition();
    if (native?.ExpoSpeechRecognitionModule?.stop) {
      try {
        native.ExpoSpeechRecognitionModule.stop();
      } catch {
        // Ignore stop failure
      }
    }
    cleanupListeners();
  }

  function speakFeedback(text, language = 'en-US') {
    if (!text) return;
    const speech = loadExpoSpeech(options.speech);
    if (!speech?.speak) return;
    try {
      speech.stop?.();
      speech.speak(String(text), { language, rate: 1.0 });
    } catch {
      // Ignore TTS runtime unavailability cleanly
    }
  }

  function stopSpeaking() {
    const speech = loadExpoSpeech(options.speech);
    if (!speech?.stop) return;
    try {
      speech.stop();
    } catch {
      // Ignore stop error
    }
  }

  return {
    checkAvailability,
    requestPermissions,
    startListening,
    stopListening,
    speakFeedback,
    stopSpeaking,
  };
}

export const defaultSpeechRecognitionService = createSpeechRecognitionService();
