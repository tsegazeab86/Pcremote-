import {
  MACRO_SCHEMA_VERSION,
  createDefaultMacroPresets,
  sanitizeMacroExportRecord,
} from '@pc-remote-connect/shared';
import { preferencesStorage } from '../../../services/storage.js';
import { validateMacroImportJson, validateMacroWorkflow } from './MacroValidator.js';
import {
  DEFAULT_MACRO_SETTINGS,
  MACROS_STORAGE_KEY,
  MACRO_SETTINGS_STORAGE_KEY,
  createMacroId,
} from './_macroHelpers.js';

function loadClipboardModule() {
  try {
    return require('expo-clipboard');
  } catch {
    return null;
  }
}

function loadFileSystemModule() {
  try {
    return require('expo-file-system');
  } catch {
    return null;
  }
}

function loadSharingModule() {
  try {
    return require('expo-sharing');
  } catch {
    return null;
  }
}

function loadDocumentPickerModule() {
  try {
    return require('expo-document-picker');
  } catch {
    return null;
  }
}

export function buildMacroExportJson(macros = []) {
  const safeList = (Array.isArray(macros) ? macros : []).map((m) =>
    sanitizeMacroExportRecord(m)
  );
  const bundle = {
    format: 'pc-remote-connect-macro-bundle',
    schemaVersion: MACRO_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    macros: safeList,
  };
  return JSON.stringify(bundle, null, 2);
}

export function resolveMacroImports({
  importedMacros = [],
  existingMacros = [],
  duplicateStrategy = 'rename_copy',
} = {}) {
  const existingIds = new Set(existingMacros.map((m) => m.id));
  const existingNames = new Set(existingMacros.map((m) => m.name.trim().toLowerCase()));
  const added = [];
  let skippedCount = 0;
  const nowIso = new Date().toISOString();

  for (const item of importedMacros) {
    const clean = sanitizeMacroExportRecord(item);
    const hasIdConflict = existingIds.has(clean.id);
    const hasNameConflict = existingNames.has(clean.name.trim().toLowerCase());

    if (hasIdConflict || hasNameConflict) {
      if (duplicateStrategy === 'skip') {
        skippedCount += 1;
        continue;
      }
      const nextId = hasIdConflict ? createMacroId('macro') : clean.id;
      const nextName = hasNameConflict ? `${clean.name} (Imported)` : clean.name;
      existingIds.add(nextId);
      existingNames.add(nextName.trim().toLowerCase());
      added.push({
        ...clean,
        id: nextId,
        name: nextName.slice(0, 64),
        isPreset: false,
        presetId: null,
        updatedAt: nowIso,
      });
    } else {
      existingIds.add(clean.id);
      existingNames.add(clean.name.trim().toLowerCase());
      added.push({
        ...clean,
        isPreset: false,
        presetId: null,
        updatedAt: nowIso,
      });
    }
  }

  return {
    mergedMacros: [...existingMacros, ...added],
    importedCount: added.length,
    skippedCount,
    autoExecute: false,
  };
}

export function createMacroStorageService(
  storage = preferencesStorage,
  platformAdapters = {}
) {
  const getClipboard = platformAdapters.getClipboard || loadClipboardModule;
  const getFs = platformAdapters.getFileSystem || loadFileSystemModule;
  const getSharing = platformAdapters.getSharing || loadSharingModule;
  const getPicker = platformAdapters.getDocumentPicker || loadDocumentPickerModule;

  async function loadMacros() {
    try {
      const raw = await storage.getItem(MACROS_STORAGE_KEY);
      if (!raw) {
        const defaults = createDefaultMacroPresets();
        await saveMacros(defaults);
        return defaults;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        const defaults = createDefaultMacroPresets();
        await saveMacros(defaults);
        return defaults;
      }
      const valid = [];
      for (const item of parsed) {
        const check = validateMacroWorkflow(item);
        if (check.ok) {
          valid.push(check.macro);
        }
      }
      return valid;
    } catch {
      const defaults = createDefaultMacroPresets();
      return defaults;
    }
  }

  async function saveMacros(macros) {
    const clean = macros.map((m) => sanitizeMacroExportRecord(m));
    await storage.setItem(MACROS_STORAGE_KEY, JSON.stringify(clean));
    return clean;
  }

  async function loadSettings() {
    try {
      const raw = await storage.getItem(MACRO_SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_MACRO_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_MACRO_SETTINGS,
        confirmBeforeRun:
          typeof parsed.confirmBeforeRun === 'boolean'
            ? parsed.confirmBeforeRun
            : DEFAULT_MACRO_SETTINGS.confirmBeforeRun,
        confirmSensitiveOnly:
          typeof parsed.confirmSensitiveOnly === 'boolean'
            ? parsed.confirmSensitiveOnly
            : DEFAULT_MACRO_SETTINGS.confirmSensitiveOnly,
        defaultStepDelayMs: Number.isFinite(Number(parsed.defaultStepDelayMs))
          ? Math.min(5000, Math.max(0, Number(parsed.defaultStepDelayMs)))
          : DEFAULT_MACRO_SETTINGS.defaultStepDelayMs,
        stepTimeoutMs: Number.isFinite(Number(parsed.stepTimeoutMs))
          ? Math.min(30000, Math.max(1000, Number(parsed.stepTimeoutMs)))
          : DEFAULT_MACRO_SETTINGS.stepTimeoutMs,
      };
    } catch {
      return { ...DEFAULT_MACRO_SETTINGS };
    }
  }

  async function saveSettings(partial = {}) {
    const current = await loadSettings();
    const next = {
      ...current,
      ...partial,
    };
    await storage.setItem(MACRO_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  function previewImport(rawJsonText, existingMacros = []) {
    return validateMacroImportJson(rawJsonText, existingMacros);
  }

  async function copyExportToClipboard(macros) {
    const jsonText = buildMacroExportJson(macros);
    const clipboard = getClipboard();
    if (!clipboard?.setStringAsync) {
      return { ok: false, jsonText, reason: 'clipboard_unavailable' };
    }
    try {
      await clipboard.setStringAsync(jsonText);
      return { ok: true, jsonText };
    } catch {
      return { ok: false, jsonText, reason: 'clipboard_failed' };
    }
  }

  async function exportToFileAndShare(macros) {
    const jsonText = buildMacroExportJson(macros);
    const fsMod = getFs();
    const sharing = getSharing();
    if (!fsMod?.cacheDirectory || !fsMod?.writeAsStringAsync) {
      return { ok: false, jsonText, reason: 'filesystem_unavailable' };
    }
    try {
      const fileUri = `${fsMod.cacheDirectory}pc-remote-macros-${Date.now()}.json`;
      await fsMod.writeAsStringAsync(fileUri, jsonText);
      if (sharing?.isAvailableAsync && (await sharing.isAvailableAsync())) {
        await sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: 'Export Macros JSON',
        });
      }
      return { ok: true, fileUri, jsonText };
    } catch {
      return { ok: false, jsonText, reason: 'export_failed' };
    }
  }

  async function pickImportFileJson() {
    const picker = getPicker();
    const fsMod = getFs();
    if (!picker?.getDocumentAsync) {
      return { ok: false, code: 'PICKER_UNAVAILABLE', messageKey: 'macros.errors.filePickerUnavailable' };
    }
    try {
      const result = await picker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) {
        return { ok: false, cancelled: true };
      }
      const asset = result.assets[0];
      let content = '';
      if (fsMod?.readAsStringAsync && asset.uri) {
        content = await fsMod.readAsStringAsync(asset.uri);
      } else if (typeof asset.file?.text === 'function') {
        content = await asset.file.text();
      }
      return { ok: true, jsonText: content, fileName: asset.name || 'macros.json' };
    } catch {
      return { ok: false, code: 'IMPORT_READ_FAILED', messageKey: 'macros.errors.importMalformedJson' };
    }
  }

  return {
    loadMacros,
    saveMacros,
    loadSettings,
    saveSettings,
    previewImport,
    resolveImports: resolveMacroImports,
    buildExportJson: buildMacroExportJson,
    copyExportToClipboard,
    exportToFileAndShare,
    pickImportFileJson,
  };
}

export const defaultMacroStorageService = createMacroStorageService();
