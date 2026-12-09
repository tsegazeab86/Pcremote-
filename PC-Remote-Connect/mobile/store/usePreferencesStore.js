import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { preferencesStorage } from '../services/storage';

export const usePreferencesStore = create(
  persist(
    (set) => ({
      themePreference: 'dark', // 'dark' | 'light' | 'system'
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
      storage: createJSONStorage(() => preferencesStorage),
      partialize: (state) => ({
        themePreference: state.themePreference,
        language: state.language,
        hapticsEnabled: state.hapticsEnabled,
        animationsEnabled: state.animationsEnabled,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHasHydrated(true);
        }
      },
    }
  )
);
