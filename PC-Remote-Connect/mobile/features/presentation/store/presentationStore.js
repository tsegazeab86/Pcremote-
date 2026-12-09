import { create } from 'zustand';
import { defaultPresentationService } from '../services/PresentationService.js';

export function createPresentationStore(service = defaultPresentationService) {
  return create((set, get) => ({
    presenting: false,
    blackScreen: false,
    timerRunning: false,
    elapsedSeconds: 0,
    slideActionCount: 0,
    lastAction: null,
    error: null,

    tickTimer: () => {
      if (get().timerRunning) {
        set((s) => ({ elapsedSeconds: s.elapsedSeconds + 1 }));
      }
    },

    resetTimer: () => set({ elapsedSeconds: 0, timerRunning: false }),

    toggleTimer: () => set((s) => ({ timerRunning: !s.timerRunning })),

    nextSlide: async () => {
      const res = await service.nextSlide();
      set({
        error: res.ok ? null : res.message || 'presentation.errors.commandFailed',
        lastAction: res.ok ? 'next' : get().lastAction,
        slideActionCount: res.ok ? get().slideActionCount + 1 : get().slideActionCount,
      });
      return res;
    },

    previousSlide: async () => {
      const res = await service.previousSlide();
      set({
        error: res.ok ? null : res.message || 'presentation.errors.commandFailed',
        lastAction: res.ok ? 'previous' : get().lastAction,
        slideActionCount: res.ok ? Math.max(0, get().slideActionCount - 1) : get().slideActionCount,
      });
      return res;
    },

    startSlideshow: async () => {
      const res = await service.startSlideshow();
      if (res.ok) {
        set({
          presenting: true,
          blackScreen: false,
          timerRunning: true,
          lastAction: 'start',
          error: null,
        });
      } else {
        set({ error: res.message || 'presentation.errors.commandFailed' });
      }
      return res;
    },

    endSlideshow: async () => {
      const res = await service.endSlideshow();
      if (res.ok) {
        set({
          presenting: false,
          blackScreen: false,
          timerRunning: false,
          lastAction: 'end',
          error: null,
        });
      } else {
        set({ error: res.message || 'presentation.errors.commandFailed' });
      }
      return res;
    },

    toggleBlackScreen: async () => {
      const res = await service.toggleBlackScreen();
      if (res.ok) {
        set((s) => ({
          blackScreen: !s.blackScreen,
          lastAction: 'blackScreen',
          error: null,
        }));
      } else {
        set({ error: res.message || 'presentation.errors.commandFailed' });
      }
      return res;
    },
  }));
}

export const usePresentationStore = createPresentationStore();
