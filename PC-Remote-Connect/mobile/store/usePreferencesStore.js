import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { preferencesStorage } from '../services/storage';

export const usePreferencesStore = create(
  persist(
    (set) => ({
      themePreference: 'light', // 'dark' | 'light' | 'system'
      language: 'en', // 'en' | 'am'
      hapticsEnabled: true,
      animationsEnabled: true,
      hasHydrated: false,

      setThemePreference: (themePreference) => set({ themePreference }),
      setLanguage: (language) => set({ language }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setAnimationsEnabled: (animationsEnabled) => set({ animationsEnabled }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: 'pc-remote-connect-preferences',
      version: 3,
      migrate: (persistedState, version) => {
        if (version < 3) {
          return {
            ...persistedState,
            themePreference: 'light',
          };
        }
        return persistedState;
      },
      storage: createJSONStorage(() => preferencesStorage),
      partialize: (state) => ({
        themePreference: state.themePreference,
        language: state.language,
        hapticsEnabled: state.hapticsEnabled,
        animationsEnabled: state.animationsEnabled,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setThemePreference('light');
          state.setHasHydrated(true);
        }
      },
    }
  )
);
