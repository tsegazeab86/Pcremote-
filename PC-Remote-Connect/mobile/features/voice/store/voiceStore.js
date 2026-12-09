import { create } from 'zustand';
import { defaultSpeechRecognitionService } from '../services/SpeechRecognitionService.js';

export function createVoiceStore(speechService = defaultSpeechRecognitionService) {
  return create((set) => ({
    availability: speechService.checkAvailability(),
    listening: false,
    transcript: '',
    lastIntent: null,
    ttsEnabled: true,
    pendingConfirmation: null,
    errorKey: null,
    statusMessage: null,
    history: [],

    refreshAvailability: () => {
      set({ availability: speechService.checkAvailability() });
    },

    setListening: (listening) => set({ listening: Boolean(listening) }),

    setTranscript: (transcript) => set({ transcript }),

    setTtsEnabled: (ttsEnabled) => set({ ttsEnabled: Boolean(ttsEnabled) }),

    setPendingConfirmation: (pendingConfirmation) => set({ pendingConfirmation }),

    setErrorKey: (errorKey) => set({ errorKey }),

    setStatusMessage: (statusMessage) => set({ statusMessage }),

    recordCommand: (entry) =>
      set((state) => ({
        lastIntent: entry.intent || null,
        history: [{ ...entry, timestamp: new Date().toISOString() }, ...state.history].slice(0, 15),
      })),

    resetSession: () => {
      speechService.stopListening();
      speechService.stopSpeaking();
      set({
        listening: false,
        pendingConfirmation: null,
      });
    },
  }));
}

export const useVoiceStore = createVoiceStore();
