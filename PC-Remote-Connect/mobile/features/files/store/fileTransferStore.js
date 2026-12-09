import { create } from 'zustand';
import { DEFAULT_MAX_FILE_BYTES } from '@pc-remote-connect/shared';
import { defaultFileTransferService } from '../services/FileTransferService.js';

export function createFileTransferStore(service = defaultFileTransferService) {
  return create((set, get) => ({
    remoteFiles: [],
    history: [],
    transferDir: null,
    maxFileBytes: DEFAULT_MAX_FILE_BYTES,
    activeTransfer: null,
    isLoading: false,
    error: null,
    lastSavedMessage: null,

    refreshAll: async () => {
      set({ isLoading: true, error: null });
      const [listRes, histRes] = await Promise.all([
        service.listRemoteFiles(),
        service.getTransferHistory(),
      ]);
      if (!listRes.ok) {
        set({
          isLoading: false,
          error: listRes.messageKey || listRes.message || 'files.errors.listFailed',
        });
        return listRes;
      }
      set({
        isLoading: false,
        remoteFiles: listRes.files || [],
        transferDir: listRes.transferDir || null,
        maxFileBytes: listRes.maxFileBytes || DEFAULT_MAX_FILE_BYTES,
        history: histRes.ok ? histRes.history || [] : get().history,
        error: null,
      });
      return listRes;
    },

    uploadPickedFile: async () => {
      set({ error: null, lastSavedMessage: null });
      const picked = await service.pickLocalFile();
      if (!picked.ok) {
        return picked;
      }
      const res = await service.uploadAsset(picked.asset, {
        maxFileBytes: get().maxFileBytes,
        onProgress: (progress) => set({ activeTransfer: progress }),
      });
      set({ activeTransfer: null });
      if (!res.ok) {
        set({ error: res.messageKey || res.message || 'files.errors.uploadFailed' });
        return res;
      }
      set({ lastSavedMessage: res.transferData?.fileName || picked.asset.name });
      await get().refreshAll();
      return res;
    },

    downloadFile: async (fileName, shareAfterSave = true) => {
      set({ error: null, lastSavedMessage: null });
      const res = await service.downloadRemoteFile(fileName, {
        shareAfterSave,
        onProgress: (progress) => set({ activeTransfer: progress }),
      });
      set({ activeTransfer: null });
      if (!res.ok) {
        set({ error: res.messageKey || res.message || 'files.errors.downloadFailed' });
        return res;
      }
      set({ lastSavedMessage: res.fileName });
      await get().refreshAll();
      return res;
    },

    cancelActiveTransfer: async () => {
      const active = get().activeTransfer;
      if (!active?.transferId) return;
      await service.cancelTransfer(active.transferId);
      set({ activeTransfer: null });
      await get().refreshAll();
    },

    clearError: () => set({ error: null, lastSavedMessage: null }),
  }));
}

export const useFileTransferStore = createFileTransferStore();
