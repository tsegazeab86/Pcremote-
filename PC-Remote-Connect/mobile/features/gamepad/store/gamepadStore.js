import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { preferencesStorage } from '../../../services/storage.js';
import { defaultGamepadService } from '../services/GamepadService.js';

export function createGamepadStore(service = defaultGamepadService) {
  return create(
    persist(
      (set, get) => ({
        layoutPreset: 'standard', // 'standard' | 'compact'
        sensitivity: 1.0,
        pressedButtons: [],
        stickVector: { x: 0, y: 0 },
        error: null,

        setLayoutPreset: (layoutPreset) => set({ layoutPreset }),

        setSensitivity: (sensitivity) =>
          set({ sensitivity: Math.max(0.5, Math.min(2.0, Number(sensitivity) || 1.0)) }),

        pressButton: async (button) => {
          const current = get().pressedButtons;
          if (!current.includes(button)) {
            set({ pressedButtons: [...current, button] });
          }
          const res = await service.pressButton(button);
          if (!res.ok) set({ error: res.message || null });
          return res;
        },

        releaseButton: async (button) => {
          set({ pressedButtons: get().pressedButtons.filter((b) => b !== button) });
          return service.releaseButton(button);
        },

        updateStick: async (x, y, force = false) => {
          set({ stickVector: { x, y } });
          return service.sendAnalogState({
            axisX: x,
            axisY: y,
            sensitivity: get().sensitivity,
            force,
          });
        },

        releaseAll: async () => {
          set({ pressedButtons: [], stickVector: { x: 0, y: 0 } });
          return service.releaseAll();
        },
      }),
      {
        name: 'pc-remote-connect:gamepad-prefs',
        storage: createJSONStorage(() => preferencesStorage),
        partialize: (state) => ({
          layoutPreset: state.layoutPreset,
          sensitivity: state.sensitivity,
        }),
      }
    )
  );
}

export const useGamepadStore = createGamepadStore();
