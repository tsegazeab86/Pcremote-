import {
  MACRO_ERROR_CODES,
  MACRO_SCHEMA_VERSION,
  MAX_MACRO_ACTIONS,
  hasDisallowedScriptPattern,
  validateMacroAction,
  validateMacroDefinition,
  validateMacroExportBundle,
} from '@pc-remote-connect/shared';

const SECRET_KEYS_PATTERN = /^(password|pin|passcode|token|sessionToken|privateKey|secret|sharedSecret|authProof|pairingCode)$/i;

function findDisallowedKey(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const hit = findDisallowedKey(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEYS_PATTERN.test(k)) {
      return k;
    }
    if (typeof v === 'string' && hasDisallowedScriptPattern(v)) {
      return `${k}:disallowed_script`;
    }
    const nested = findDisallowedKey(v, depth + 1);
    if (nested) return nested;
  }
  return null;
}

export function validateMacroStep(step) {
  const parsed = validateMacroAction(step);
  if (!parsed.success) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.UNSUPPORTED_ACTION,
      messageKey: 'macros.errors.unsupportedAction',
      issues: parsed.error.issues,
    };
  }
  return { ok: true, step: parsed.data };
}

export function validateMacroWorkflow(macro, { requireEnabledStep = false } = {}) {
  const parsed = validateMacroDefinition(macro);
  if (!parsed.success) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.INVALID_MACRO,
      messageKey: 'macros.errors.invalidMacro',
      issues: parsed.error.issues,
    };
  }

  const normalized = parsed.data;
  if (normalized.actions.length > MAX_MACRO_ACTIONS) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.INVALID_MACRO,
      messageKey: 'macros.errors.tooManySteps',
    };
  }

  if (requireEnabledStep && !normalized.actions.some((s) => s.enabled !== false)) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.INVALID_MACRO,
      messageKey: 'macros.errors.noEnabledSteps',
    };
  }

  return { ok: true, macro: normalized };
}

export function reorderMacroStepsList(actions, fromIndex, toIndex) {
  if (!Array.isArray(actions)) return [];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= actions.length ||
    toIndex >= actions.length ||
    fromIndex === toIndex
  ) {
    return [...actions];
  }
  const next = [...actions];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Strictly validate an imported macro JSON string.
 * Rejects malformed JSON, unsupported action types, script patterns, secret fields, or bad schemaVersion.
 * Also reports ID/name conflicts cleanly so the user decides skip vs rename copy; NEVER executes imported macros.
 */
export function validateMacroImportJson(rawText, existingMacros = []) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.IMPORT_INVALID,
      messageKey: 'macros.errors.importEmpty',
    };
  }

  let parsedRaw;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.IMPORT_INVALID,
      messageKey: 'macros.errors.importMalformedJson',
    };
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.IMPORT_INVALID,
      messageKey: 'macros.errors.importInvalidSchema',
    };
  }

  const secretOrScriptHit = findDisallowedKey(parsedRaw);
  if (secretOrScriptHit) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.IMPORT_INVALID,
      messageKey: 'macros.errors.importUnsafeContent',
      detail: secretOrScriptHit,
    };
  }

  let candidateMacros = [];
  if (Array.isArray(parsedRaw.macros)) {
    const bundleResult = validateMacroExportBundle(parsedRaw);
    if (!bundleResult.success) {
      return {
        ok: false,
        code: MACRO_ERROR_CODES.IMPORT_INVALID,
        messageKey: 'macros.errors.importInvalidSchema',
        issues: bundleResult.error.issues,
      };
    }
    candidateMacros = bundleResult.data.macros;
  } else {
    if (
      parsedRaw.schemaVersion !== undefined &&
      parsedRaw.schemaVersion !== MACRO_SCHEMA_VERSION
    ) {
      return {
        ok: false,
        code: MACRO_ERROR_CODES.IMPORT_INVALID,
        messageKey: 'macros.errors.importUnsupportedVersion',
      };
    }
    const singleResult = validateMacroDefinition(parsedRaw);
    if (!singleResult.success) {
      return {
        ok: false,
        code: MACRO_ERROR_CODES.IMPORT_INVALID,
        messageKey: 'macros.errors.importInvalidSchema',
        issues: singleResult.error.issues,
      };
    }
    candidateMacros = [singleResult.data];
  }

  const existingIds = new Set(existingMacros.map((m) => m.id));
  const existingNames = new Set(existingMacros.map((m) => m.name.trim().toLowerCase()));
  const conflicts = [];

  for (const item of candidateMacros) {
    const idConflict = existingIds.has(item.id);
    const nameConflict = existingNames.has(item.name.trim().toLowerCase());
    if (idConflict || nameConflict) {
      conflicts.push({
        macroId: item.id,
        macroName: item.name,
        idConflict,
        nameConflict,
      });
    }
  }

  return {
    ok: true,
    macros: candidateMacros,
    conflicts,
    autoExecute: false,
  };
}
