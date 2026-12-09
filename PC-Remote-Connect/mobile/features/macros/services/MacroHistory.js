import { MACRO_HISTORY_MAX_BYTES, noop } from './_macroHelpers.js';
import { MAX_MACRO_HISTORY, MacroHistoryEntrySchema } from '@pc-remote-connect/shared';
import { preferencesStorage } from '../../../services/storage.js';

export const MACRO_HISTORY_STORAGE_KEY = 'pc-remote-connect:macro-history-v1';

export function createMacroHistoryService(storage = preferencesStorage) {
  let cachedHistory = null;

  async function loadHistory() {
    if (Array.isArray(cachedHistory)) {
      return [...cachedHistory];
    }
    try {
      const raw = await storage.getItem(MACRO_HISTORY_STORAGE_KEY);
      if (!raw) {
        cachedHistory = [];
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        cachedHistory = [];
        return [];
      }
      const valid = [];
      for (const entry of parsed.slice(0, MAX_MACRO_HISTORY)) {
        const check = MacroHistoryEntrySchema.safeParse(entry);
        if (check.success) {
          valid.push(check.data);
        }
      }
      cachedHistory = valid;
      return [...valid];
    } catch {
      cachedHistory = [];
      return [];
    }
  }

  async function persist(entries) {
    const bounded = entries.slice(0, MAX_MACRO_HISTORY);
    cachedHistory = bounded;
    const serialized = JSON.stringify(bounded);
    if (serialized.length <= MACRO_HISTORY_MAX_BYTES) {
      await storage.setItem(MACRO_HISTORY_STORAGE_KEY, serialized);
    } else {
      const trimmed = bounded.slice(0, Math.max(10, Math.floor(bounded.length / 2)));
      cachedHistory = trimmed;
      await storage.setItem(MACRO_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
    }
    return [...cachedHistory];
  }

  async function appendRecord(entry) {
    const check = MacroHistoryEntrySchema.safeParse(entry);
    if (!check.success) {
      noop();
      return loadHistory();
    }
    const existing = await loadHistory();
    const next = [check.data, ...existing].slice(0, MAX_MACRO_HISTORY);
    return persist(next);
  }

  async function clearHistory() {
    cachedHistory = [];
    await storage.removeItem(MACRO_HISTORY_STORAGE_KEY);
    return [];
  }

  return {
    loadHistory,
    appendRecord,
    clearHistory,
  };
}

export const defaultMacroHistoryService = createMacroHistoryService();
