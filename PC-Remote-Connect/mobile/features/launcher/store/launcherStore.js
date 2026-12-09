import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { preferencesStorage } from '../../../services/storage.js';
import { defaultLauncherService } from '../services/LauncherService.js';

export function createLauncherStore(service = defaultLauncherService) {
  return create(
    persist(
      (set, get) => ({
        apps: [],
        favoriteIds: ['notepad', 'msedge', 'explorer'],
        recentIds: [],
        searchQuery: '',
        isLoading: false,
        error: null,
        statusMessage: null,

        setSearchQuery: (searchQuery) => set({ searchQuery }),

        toggleFavorite: (appId) => {
          const favs = get().favoriteIds;
          const exists = favs.includes(appId);
          set({
            favoriteIds: exists ? favs.filter((id) => id !== appId) : [appId, ...favs],
          });
        },

        refreshApps: async () => {
          set({ isLoading: true, error: null });
          const res = await service.listApps();
          if (!res.ok) {
            set({
              isLoading: false,
              error: res.message || 'launcher.errors.listFailed',
            });
            return res;
          }
          set({
            isLoading: false,
            apps: res.apps || [],
            error: null,
          });
          return res;
        },

        launchApp: async (appId) => {
          set({ error: null, statusMessage: null });
          const res = await service.launchApp(appId);
          if (!res.ok) {
            set({ error: res.message || 'launcher.errors.launchFailed' });
            return res;
          }
          const recent = [appId, ...get().recentIds.filter((id) => id !== appId)].slice(0, 6);
          set({
            recentIds: recent,
            statusMessage: res.message || 'Launched',
            ...(Array.isArray(res.appList) ? { apps: res.appList } : {}),
          });
          return res;
        },

        addShortcut: async ({ name, executablePath, confirmExplicit }) => {
          set({ error: null, statusMessage: null });
          const res = await service.addShortcut({ name, executablePath, confirmExplicit });
          if (!res.ok) {
            set({ error: res.reason || res.message || 'launcher.errors.addFailed' });
            return res;
          }
          set({
            apps: Array.isArray(res.appList) ? res.appList : get().apps,
            statusMessage: res.message || 'Added shortcut',
          });
          return res;
        },

        removeShortcut: async (appId) => {
          set({ error: null, statusMessage: null });
          const res = await service.removeShortcut(appId);
          if (!res.ok) {
            set({ error: res.message || 'launcher.errors.removeFailed' });
            return res;
          }
          set({
            apps: Array.isArray(res.appList) ? res.appList : get().apps.filter((a) => a.appId !== appId),
            favoriteIds: get().favoriteIds.filter((id) => id !== appId),
            recentIds: get().recentIds.filter((id) => id !== appId),
          });
          return res;
        },

        clearError: () => set({ error: null, statusMessage: null }),
      }),
      {
        name: 'pc-remote-connect:launcher-prefs',
        storage: createJSONStorage(() => preferencesStorage),
        partialize: (state) => ({
          favoriteIds: state.favoriteIds,
          recentIds: state.recentIds,
        }),
      }
    )
  );
}

export const useLauncherStore = createLauncherStore();
