import { z } from 'zod';
import {
  ALLOWED_SHORTCUT_IDS,
  MAX_KEYBOARD_TEXT_LENGTH,
  MOUSE_COMMAND_TYPES,
} from '../../constants/messageTypes.js';
import {
  MACRO_ACTION_CATEGORIES,
  MACRO_ALLOWED_MEDIA_ACTIONS,
  MACRO_ALLOWED_MOUSE_CLICKS,
  MACRO_ALLOWED_NAV_ROUTES,
  MACRO_ALLOWED_PRESENTATION_ACTIONS,
  MACRO_BLOCKED_APP_IDS,
  MACRO_EXECUTION_STATES,
  MACRO_ICONS,
  MACRO_SCHEMA_VERSION,
  MAX_MACRO_ACTIONS,
  MAX_MACRO_DELAY_MS,
  hasDisallowedScriptPattern,
} from './MacroProtocol.js';

const baseStepFields = {
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().max(80).optional().default(''),
  delayMs: z.number().int().min(0).max(MAX_MACRO_DELAY_MS).default(0),
  enabled: z.boolean().default(true),
};

const MouseClickStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.MOUSE_CLICK),
    params: z
      .object({
        command: z.enum(/** @type {[string, ...string[]]} */ (MACRO_ALLOWED_MOUSE_CLICKS)),
      })
      .strict(),
  })
  .strict();

const KeyboardShortcutStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT),
    params: z
      .object({
        shortcutId: z.enum(/** @type {[string, ...string[]]} */ (ALLOWED_SHORTCUT_IDS)),
      })
      .strict(),
  })
  .strict();

const TextInputStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.TEXT_INPUT),
    params: z
      .object({
        text: z
          .string()
          .min(1)
          .max(MAX_KEYBOARD_TEXT_LENGTH)
          .refine((val) => !val.includes('\0'), {
            message: 'Null bytes are not permitted in text input.',
          }),
      })
      .strict(),
  })
  .strict();

const MediaControlStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.MEDIA_CONTROL),
    params: z
      .object({
        command: z.enum(/** @type {[string, ...string[]]} */ (MACRO_ALLOWED_MEDIA_ACTIONS)),
      })
      .strict(),
  })
  .strict();

const ScrollStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.SCROLL),
    params: z
      .object({
        command: z.literal(MOUSE_COMMAND_TYPES.SCROLL).optional().default(MOUSE_COMMAND_TYPES.SCROLL),
        deltaX: z.number().finite().min(-200).max(200).default(0),
        deltaY: z.number().finite().min(-200).max(200).default(120),
      })
      .strict(),
  })
  .strict();

const LaunchAppStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.LAUNCH_APP),
    params: z
      .object({
        appId: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .regex(/^[a-zA-Z0-9_-]+$/)
          .refine((val) => !MACRO_BLOCKED_APP_IDS.includes(val.toLowerCase()), {
            message: 'Command interpreters and shell executables are blocked.',
          })
          .refine((val) => !hasDisallowedScriptPattern(val), {
            message: 'Script execution identifiers are blocked.',
          }),
        appName: z.string().trim().max(80).optional(),
      })
      .strict(),
  })
  .strict();

const PresentationNavStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.PRESENTATION_NAV),
    params: z
      .object({
        command: z.enum(/** @type {[string, ...string[]]} */ (MACRO_ALLOWED_PRESENTATION_ACTIONS)),
      })
      .strict(),
  })
  .strict();

const AppNavigateStepSchema = z
  .object({
    ...baseStepFields,
    category: z.literal(MACRO_ACTION_CATEGORIES.APP_NAVIGATE),
    params: z
      .object({
        route: z.enum(/** @type {[string, ...string[]]} */ (MACRO_ALLOWED_NAV_ROUTES)),
      })
      .strict(),
  })
  .strict();

export const MacroActionSchema = z.discriminatedUnion('category', [
  MouseClickStepSchema,
  KeyboardShortcutStepSchema,
  TextInputStepSchema,
  MediaControlStepSchema,
  ScrollStepSchema,
  LaunchAppStepSchema,
  PresentationNavStepSchema,
  AppNavigateStepSchema,
]);

export const MacroDefinitionSchema = z
  .object({
    schemaVersion: z.literal(MACRO_SCHEMA_VERSION).default(MACRO_SCHEMA_VERSION),
    id: z.string().trim().min(2).max(96).regex(/^[a-zA-Z0-9_-]+$/),
    name: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .refine((v) => !hasDisallowedScriptPattern(v), {
        message: 'Macro name cannot contain disallowed script executables.',
      }),
    description: z.string().trim().max(240).optional().default(''),
    icon: z.enum(/** @type {[string, ...string[]]} */ (MACRO_ICONS)).default('zap'),
    isPreset: z.boolean().default(false),
    presetId: z.string().trim().max(32).nullable().optional().default(null),
    targetPcDeviceId: z.string().trim().min(1).max(128).default('any'),
    targetPcName: z.string().trim().max(128).nullable().optional().default(null),
    enabled: z.boolean().default(true),
    confirmBeforeRun: z.boolean().default(false),
    createdAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime().optional(),
    actions: z.array(MacroActionSchema).min(1).max(MAX_MACRO_ACTIONS),
  })
  .strict();

export const MacroExportBundleSchema = z
  .object({
    format: z.literal('pc-remote-connect-macro-bundle').default('pc-remote-connect-macro-bundle'),
    schemaVersion: z.literal(MACRO_SCHEMA_VERSION),
    exportedAt: z.string().datetime(),
    macros: z.array(MacroDefinitionSchema).min(1).max(100),
  })
  .strict();

export const MacroHistoryEntrySchema = z
  .object({
    id: z.string().min(4).max(96),
    macroId: z.string().min(2).max(96),
    macroName: z.string().min(1).max(64),
    targetPcDeviceId: z.string().min(1).max(128),
    targetPcName: z.string().max(128).nullable().optional().default(null),
    status: z.enum([
      MACRO_EXECUTION_STATES.COMPLETED,
      MACRO_EXECUTION_STATES.CANCELLED,
      MACRO_EXECUTION_STATES.REVOKED,
      MACRO_EXECUTION_STATES.FAILED,
    ]),
    completedSteps: z.number().int().min(0).max(MAX_MACRO_ACTIONS),
    totalSteps: z.number().int().min(0).max(MAX_MACRO_ACTIONS),
    errorCode: z.string().max(64).nullable().optional().default(null),
    errorMessageKey: z.string().max(128).nullable().optional().default(null),
    durationMs: z.number().int().min(0),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime(),
  })
  .strict();

export function validateMacroAction(input) {
  return MacroActionSchema.safeParse(input);
}

export function validateMacroDefinition(input) {
  return MacroDefinitionSchema.safeParse(input);
}

export function validateMacroExportBundle(input) {
  return MacroExportBundleSchema.safeParse(input);
}
