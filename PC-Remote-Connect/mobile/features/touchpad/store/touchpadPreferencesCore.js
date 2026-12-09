import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const DEFAULT_TOUCHPAD_PREFERENCES = Object.freeze({
  mode: 'basic', // 'basic' | 'advanced'
  pointerSensitivity: 'medium', // 'low' | 'medium' | 'high' | 'custom'
  customSensitivity: 1.2,
  scrollSensitivity: 'medium', // 'low' | 'medium' | 'high'
  pointerAcceleration: true,
  hapticFeedback: true,
  doubleTapEnabled: true,
  twoFingerScrollEnabled: true,
  twoFingerRightClickEnabled: true,
});

/**
 * Create a touchpad preferences store with an injected storage adapter.
 * Never stores authentication credentials or secrets.
 */
export function createTouchpadStore(storageAdapter) {
  const storeCreator = (set) => ({
    ...DEFAULT_TOUCHPAD_PREFERENCES,

    setMode: (mode) => set({ mode: mode === 'advanced' ? 'advanced' : 'basic' }),
    setPointerSensitivity: (pointerSensitivity) => set({ pointerSensitivity }),
    setCustomSensitivity: (value) => {
      const clamped = Math.max(0.4, Math.min(2.5, Number(value) || 1.2));
      set({ customSensitivity: Number(clamped.toFixed(2)) });
    },
    setScrollSensitivity: (scrollSensitivity) => set({ scrollSensitivity }),
    setPointerAcceleration: (pointerAcceleration) => set({ pointerAcceleration: Boolean(pointerAcceleration) }),
    setHapticFeedback: (hapticFeedback) => set({ hapticFeedback: Boolean(hapticFeedback) }),
    setDoubleTapEnabled: (doubleTapEnabled) => set({ doubleTapEnabled: Boolean(doubleTapEnabled) }),
    setTwoFingerScrollEnabled: (twoFingerScrollEnabled) =>
      set({ twoFingerScrollEnabled: Boolean(twoFingerScrollEnabled) }),
    setTwoFingerRightClickEnabled: (twoFingerRightClickEnabled) =>
      set({ twoFingerRightClickEnabled: Boolean(twoFingerRightClickEnabled) }),
    resetDefaults: () => set({ ...DEFAULT_TOUCHPAD_PREFERENCES }),
  });

  if (!storageAdapter) {
    return create(storeCreator);
  }

  return create(
    persist(storeCreator, {
      name: 'pc-remote-connect-touchpad-prefs',
      storage: createJSONStorage(() => storageAdapter),
    })
  );
}
