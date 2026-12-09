import { create } from 'zustand';
import { defaultClipboardService } from '../services/ClipboardService.js';

export function createClipboardStore(service = defaultClipboardService) {
  return create((set, get) => ({
    syncEnabled: true,
    previewText: '',
    lastDirection: null,
    lastSyncedAt: null,
    isSyncing: false,
    truncated: false,
    error: null,

    setSyncEnabled: (enabled) => set({ syncEnabled: Boolean(enabled), error: null }),

    setPreviewText: (previewText) => set({ previewText }),

    clearPreview: () =>
      set({
        previewText: '',
        lastDirection: null,
        lastSyncedAt: null,
        truncated: false,
        error: null,
      }),

    loadLocalClipboard: async () => {
      const localText = await service.readLocalClipboard();
      set({ previewText: localText, error: null });
      return localText;
    },

    pushToPC: async (customText) => {
      if (!get().syncEnabled) {
        set({ error: 'clipboard.errors.syncDisabled' });
        return { ok: false };
      }
      set({ isSyncing: true, error: null });
      const res = await service.sendPhoneToPC(customText);
      if (!res.ok) {
        set({ isSyncing: false, error: res.message || 'clipboard.errors.syncFailed' });
        return res;
      }
      set({
        isSyncing: false,
        previewText: res.text,
        lastDirection: 'phoneToPc',
        lastSyncedAt: res.syncedAt,
        truncated: false,
        error: null,
      });
      return res;
    },

    pullFromPC: async () => {
      if (!get().syncEnabled) {
        set({ error: 'clipboard.errors.syncDisabled' });
        return { ok: false };
      }
      set({ isSyncing: true, error: null });
      const res = await service.pullPCToPhone();
      if (!res.ok) {
        set({ isSyncing: false, error: res.message || 'clipboard.errors.syncFailed' });
        return res;
      }
      set({
        isSyncing: false,
        previewText: res.text,
        lastDirection: 'pcToPhone',
        lastSyncedAt: res.syncedAt,
        truncated: Boolean(res.truncated),
        error: null,
      });
      return res;
    },
  }));
}

export const useClipboardStore = createClipboardStore();
