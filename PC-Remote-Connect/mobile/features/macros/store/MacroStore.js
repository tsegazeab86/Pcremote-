import { create } from 'zustand';
import {
  MACRO_EXECUTION_STATES,
  createDefaultMacroPresets,
  sanitizeMacroExportRecord,
  shouldConfirmMacroExecution,
} from '@pc-remote-connect/shared';
import { useConnectionStore } from '../../../store/connectionStore.js';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';
import { createMacroExecutionManager } from '../services/MacroExecutionManager.js';
import { defaultMacroHistoryService } from '../services/MacroHistory.js';
import { defaultMacroStorageService } from '../services/MacroStorageService.js';
import { reorderMacroStepsList, validateMacroWorkflow } from '../services/MacroValidator.js';
import { DEFAULT_MACRO_SETTINGS, createMacroId } from '../services/_macroHelpers.js';

const INITIAL_EXECUTION = Object.freeze({
  status: MACRO_EXECUTION_STATES.IDLE,
  macroId: null,
  macroName: '',
  completedSteps: 0,
  totalSteps: 0,
  currentStepIndex: 0,
  currentStepLabel: '',
  errorCode: null,
  errorMessageKey: null,
});

export function createMacroStore({
  storageService = defaultMacroStorageService,
  historyService = defaultMacroHistoryService,
  connectionManager = defaultConnectionManager,
  getActivePcInfo = () => useConnectionStore.getState().pcInfo,
  onNavigate = null,
} = {}) {
  let externalNavigate = onNavigate;

  const executionManager = createMacroExecutionManager({
    connectionManager,
    getActivePcInfo,
    onNavigate: async (route) => {
      if (typeof externalNavigate === 'function') {
        await externalNavigate(route);
      }
    },
  });

  return create((set, get) => ({
    macros: [],
    history: [],
    settings: { ...DEFAULT_MACRO_SETTINGS },
    execution: { ...INITIAL_EXECUTION },
    initialized: false,
    lastError: null,

    setNavigator: (fn) => {
      externalNavigate = typeof fn === 'function' ? fn : null;
    },

    initialize: async () => {
      const [macros, history, settings] = await Promise.all([
        storageService.loadMacros(),
        historyService.loadHistory(),
        storageService.loadSettings(),
      ]);
      set({
        macros,
        history,
        settings,
        initialized: true,
        lastError: null,
      });
      return { macros, history, settings };
    },

    saveMacro: async (draft) => {
      const now = new Date().toISOString();
      const candidate = sanitizeMacroExportRecord({
        ...draft,
        id: draft?.id || createMacroId('macro'),
        createdAt: draft?.createdAt || now,
        updatedAt: now,
      });

      const validation = validateMacroWorkflow(candidate);
      if (!validation.ok) {
        set({ lastError: { code: validation.code, messageKey: validation.messageKey } });
        return validation;
      }

      const current = get().macros;
      const idx = current.findIndex((item) => item.id === validation.macro.id);
      const nextList =
        idx >= 0
          ? current.map((item, i) => (i === idx ? validation.macro : item))
          : [...current, validation.macro];

      const saved = await storageService.saveMacros(nextList);
      set({ macros: saved, lastError: null });
      return { ok: true, macro: validation.macro };
    },

    deleteMacro: async (id) => {
      const next = get().macros.filter((m) => m.id !== id);
      const saved = await storageService.saveMacros(next);
      set({ macros: saved, lastError: null });
      return { ok: true };
    },

    duplicateMacro: async (id) => {
      const source = get().macros.find((m) => m.id === id);
      if (!source) return { ok: false, messageKey: 'macros.errors.notFound' };
      const now = new Date().toISOString();
      const copy = sanitizeMacroExportRecord({
        ...source,
        id: createMacroId('macro'),
        isPreset: false,
        presetId: null,
        name: `${source.name} (Copy)`.slice(0, 64),
        createdAt: now,
        updatedAt: now,
        actions: source.actions.map((step, index) => ({
          ...step,
          id: createMacroId(`step-${index + 1}`),
        })),
      });
      const saved = await storageService.saveMacros([...get().macros, copy]);
      set({ macros: saved, lastError: null });
      return { ok: true, macro: copy };
    },

    toggleMacroEnabled: async (id) => {
      const target = get().macros.find((m) => m.id === id);
      if (!target) return { ok: false };
      return get().saveMacro({ ...target, enabled: !target.enabled });
    },

    reorderMacroSteps: async (id, fromIndex, toIndex) => {
      const target = get().macros.find((m) => m.id === id);
      if (!target) return { ok: false };
      const reordered = reorderMacroStepsList(target.actions, fromIndex, toIndex);
      return get().saveMacro({ ...target, actions: reordered });
    },

    resetPresets: async () => {
      const presets = createDefaultMacroPresets(new Date().toISOString());
      const presetIds = new Set(presets.map((p) => p.id));
      const customOnly = get().macros.filter((m) => !presetIds.has(m.id));
      const merged = [...presets, ...customOnly];
      const saved = await storageService.saveMacros(merged);
      set({ macros: saved, lastError: null });
      return { ok: true };
    },

    updateSettings: async (partial) => {
      const next = await storageService.saveSettings(partial);
      set({ settings: next });
      return next;
    },

    needsConfirmation: (macroOrId) => {
      const macro =
        typeof macroOrId === 'string'
          ? get().macros.find((m) => m.id === macroOrId)
          : macroOrId;
      return shouldConfirmMacroExecution(macro, get().settings);
    },

    runMacro: async (macroOrId, { confirmed = false, onNavigate: stepNav } = {}) => {
      const macro =
        typeof macroOrId === 'string'
          ? get().macros.find((m) => m.id === macroOrId)
          : macroOrId;
      if (!macro) {
        return { ok: false, messageKey: 'macros.errors.notFound' };
      }
      if (macro.enabled === false) {
        return { ok: false, messageKey: 'macros.errors.macroDisabled' };
      }
      if (!confirmed && get().needsConfirmation(macro)) {
        return {
          ok: false,
          requiresConfirmation: true,
          macro,
        };
      }

      const result = await executionManager.executeMacro(macro, {
        stepTimeoutMs: get().settings.stepTimeoutMs,
        onNavigate: stepNav,
        onProgress: (progress) => {
          set({
            execution: {
              ...INITIAL_EXECUTION,
              ...progress,
            },
          });
        },
      });

      if (result.historyEntry) {
        const nextHistory = await historyService.appendRecord(result.historyEntry);
        set({ history: nextHistory });
      }

      if (!result.ok) {
        set({
          lastError: {
            code: result.errorCode || result.code || null,
            messageKey: result.errorMessageKey || result.messageKey || 'macros.errors.stepFailed',
          },
        });
      } else {
        set({ lastError: null });
      }

      return result;
    },

    pauseExecution: () => executionManager.pause(),
    resumeExecution: () => executionManager.resume(),
    stopExecution: () => executionManager.stop(),

    testAction: async (action, options = {}) => {
      return executionManager.testSingleAction(action, {
        targetPcDeviceId: options.targetPcDeviceId || 'any',
        stepTimeoutMs: get().settings.stepTimeoutMs,
        onNavigate: options.onNavigate,
      });
    },

    previewImportJson: (rawJsonText) => {
      return storageService.previewImport(rawJsonText, get().macros);
    },

    commitImportMacros: async (importedMacros, duplicateStrategy = 'rename_copy') => {
      const resolved = storageService.resolveImports({
        importedMacros,
        existingMacros: get().macros,
        duplicateStrategy,
      });
      const saved = await storageService.saveMacros(resolved.mergedMacros);
      set({ macros: saved, lastError: null });
      return {
        ok: true,
        importedCount: resolved.importedCount,
        skippedCount: resolved.skippedCount,
        autoExecute: false,
      };
    },

    exportMacros: (macroIds = null) => {
      const all = get().macros;
      const subset =
        Array.isArray(macroIds) && macroIds.length > 0
          ? all.filter((m) => macroIds.includes(m.id))
          : all;
      return storageService.buildExportJson(subset);
    },

    copyExportBundle: async (macroIds = null) => {
      const all = get().macros;
      const subset =
        Array.isArray(macroIds) && macroIds.length > 0
          ? all.filter((m) => macroIds.includes(m.id))
          : all;
      return storageService.copyExportToClipboard(subset);
    },

    exportBundleToFile: async (macroIds = null) => {
      const all = get().macros;
      const subset =
        Array.isArray(macroIds) && macroIds.length > 0
          ? all.filter((m) => macroIds.includes(m.id))
          : all;
      return storageService.exportToFileAndShare(subset);
    },

    pickImportFile: () => storageService.pickImportFileJson(),

    clearHistory: async () => {
      await historyService.clearHistory();
      set({ history: [] });
    },

    clearExecutionFeedback: () => {
      if (!executionManager.isRunning()) {
        set({ execution: { ...INITIAL_EXECUTION }, lastError: null });
      }
    },
  }));
}

export const useMacroStore = createMacroStore();
