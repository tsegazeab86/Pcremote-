import { create } from 'zustand';

export const KEYBOARD_MODES = Object.freeze({
  TEXT: 'text',
  SPECIAL: 'special',
  SHORTCUTS: 'shortcuts',
});

const VALID_MODES = new Set(Object.values(KEYBOARD_MODES));

/**
 * In-memory Smart Keyboard state store.
 * Privacy rule: typed draft text is intentionally never persisted to storage.
 */
export const useKeyboardStore = create((set) => ({
  mode: KEYBOARD_MODES.TEXT,
  draftText: '',
  selectedModifiers: [],
  pendingCommand: null,
  lastCommandStatus: null,
  validationError: null,

  setMode: (mode) =>
    set((state) => ({
      mode: VALID_MODES.has(mode) ? mode : state.mode,
      validationError: null,
    })),

  setDraftText: (draftText) =>
    set({
      draftText: typeof draftText === 'string' ? draftText : '',
      validationError: null,
    }),

  clearDraftText: () =>
    set({
      draftText: '',
      validationError: null,
    }),

  toggleModifier: (modifierKey) =>
    set((state) => {
      const exists = state.selectedModifiers.includes(modifierKey);
      return {
        selectedModifiers: exists
          ? state.selectedModifiers.filter((k) => k !== modifierKey)
          : [...state.selectedModifiers, modifierKey],
      };
    }),

  setSelectedModifiers: (modifiers) =>
    set({
      selectedModifiers: Array.isArray(modifiers) ? [...new Set(modifiers)] : [],
    }),

  clearModifiers: () =>
    set({
      selectedModifiers: [],
    }),

  setPendingCommand: (pendingCommand) => set({ pendingCommand }),

  setLastCommandStatus: (lastCommandStatus) => set({ lastCommandStatus }),

  setValidationError: (validationError) => set({ validationError }),

  resetKeyboardState: () =>
    set({
      mode: KEYBOARD_MODES.TEXT,
      draftText: '',
      selectedModifiers: [],
      pendingCommand: null,
      lastCommandStatus: null,
      validationError: null,
    }),
}));
