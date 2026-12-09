import { create } from 'zustand';
import { validateMediaInfo } from '@pc-remote-connect/shared';

/**
 * In-memory Media Controller state store.
 * Real media metadata and volume level remain null until supplied by an authenticated PC Agent.
 */
export const useMediaStore = create((set) => ({
  mediaInfo: null,
  playbackStatus: null,
  volumeLevel: null,
  isMuted: null,
  pendingCommand: null,
  lastCommandStatus: null,
  error: null,

  applyValidatedMediaInfo: (rawInfo) => {
    if (rawInfo == null) {
      set({
        mediaInfo: null,
        playbackStatus: null,
        volumeLevel: null,
        isMuted: null,
        error: null,
      });
      return { ok: true, data: null };
    }

    const parsed = validateMediaInfo(rawInfo);
    if (!parsed.success) {
      set({
        error: 'media.errors.invalidMetadata',
      });
      return { ok: false, issues: parsed.error.issues };
    }

    const info = parsed.data;
    set({
      mediaInfo: info,
      playbackStatus: info.playbackStatus ?? null,
      volumeLevel: typeof info.volumeLevel === 'number' ? info.volumeLevel : null,
      isMuted: typeof info.isMuted === 'boolean' ? info.isMuted : null,
      error: null,
    });
    return { ok: true, data: info };
  },

  setPendingCommand: (pendingCommand) => set({ pendingCommand }),

  setLastCommandStatus: (lastCommandStatus) => set({ lastCommandStatus }),

  setError: (error) => set({ error }),

  clearMediaInfo: () =>
    set({
      mediaInfo: null,
      playbackStatus: null,
      volumeLevel: null,
      isMuted: null,
    }),

  resetMediaState: () =>
    set({
      mediaInfo: null,
      playbackStatus: null,
      volumeLevel: null,
      isMuted: null,
      pendingCommand: null,
      lastCommandStatus: null,
      error: null,
    }),
}));
