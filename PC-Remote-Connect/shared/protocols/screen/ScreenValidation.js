import { z } from 'zod';
import { SCREEN_COMMAND_TYPES } from '../../constants/messageTypes.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { PROTOCOL_VERSION } from '../protocol.js';
import {
  SCREEN_ALLOWED_FPS,
  SCREEN_ENCODINGS,
  SCREEN_MAX_DIMENSION,
  SCREEN_MAX_FRAME_BYTES,
  SCREEN_MIN_DIMENSION,
  SCREEN_QUALITY_MODES,
  SCREEN_RESOLUTION_MODES,
  SCREEN_STREAM_STATES,
} from './ScreenProtocol.js';

const resolutionValues = Object.values(SCREEN_RESOLUTION_MODES);
const qualityValues = Object.values(SCREEN_QUALITY_MODES);
const encodingValues = Object.values(SCREEN_ENCODINGS);
const stateValues = Object.values(SCREEN_STREAM_STATES);
const errorCodeValues = Object.values(ERROR_CODES);

export const ScreenFpsSchema = z
  .number()
  .int()
  .refine((val) => SCREEN_ALLOWED_FPS.includes(val), {
    message: `FPS must be one of ${SCREEN_ALLOWED_FPS.join(', ')}`,
  });

export const ScreenSettingsSchema = z.object({
  resolution: z.enum(/** @type {[string, ...string[]]} */ (resolutionValues)).default('medium'),
  fps: ScreenFpsSchema.default(15),
  quality: z.enum(/** @type {[string, ...string[]]} */ (qualityValues)).default('balanced'),
  displayIndex: z.number().int().min(0).max(15).default(0),
  encoding: z.enum(/** @type {[string, ...string[]]} */ (encodingValues)).default('jpeg'),
});

export const ScreenConfigurePayloadSchema = z
  .object({
    resolution: z.enum(/** @type {[string, ...string[]]} */ (resolutionValues)).optional(),
    fps: ScreenFpsSchema.optional(),
    quality: z.enum(/** @type {[string, ...string[]]} */ (qualityValues)).optional(),
    displayIndex: z.number().int().min(0).max(15).optional(),
    encoding: z.enum(/** @type {[string, ...string[]]} */ (encodingValues)).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one stream setting field is required',
  });

export const ScreenDisplayInfoSchema = z.object({
  index: z.number().int().min(0).max(15),
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(128),
  width: z.number().int().min(SCREEN_MIN_DIMENSION).max(SCREEN_MAX_DIMENSION),
  height: z.number().int().min(SCREEN_MIN_DIMENSION).max(SCREEN_MAX_DIMENSION),
  x: z.number().int().default(0),
  y: z.number().int().default(0),
  isPrimary: z.boolean().default(false),
});

export const ScreenFrameMetadataSchema = z.object({
  sequence: z.number().int().min(1).max(0xffffffff),
  width: z.number().int().min(SCREEN_MIN_DIMENSION).max(SCREEN_MAX_DIMENSION),
  height: z.number().int().min(SCREEN_MIN_DIMENSION).max(SCREEN_MAX_DIMENSION),
  encoding: z.enum(/** @type {[string, ...string[]]} */ (encodingValues)),
  displayIndex: z.number().int().min(0).max(15).default(0),
  timestampMs: z.number().finite().positive().optional(),
  byteLength: z.number().int().min(1).max(SCREEN_MAX_FRAME_BYTES).optional(),
});

export const ScreenStatusPayloadSchema = z.object({
  state: z.enum(/** @type {[string, ...string[]]} */ (stateValues)),
  active: z.boolean(),
  ownerStopAvailable: z.boolean().default(true),
  supportedEncodings: z.array(z.enum(/** @type {[string, ...string[]]} */ (encodingValues))).default(['jpeg']),
  displays: z.array(ScreenDisplayInfoSchema).default([]),
  activeDisplayIndex: z.number().int().min(0).max(15).default(0),
  settings: ScreenSettingsSchema,
  effectiveSettings: z.record(z.unknown()).nullable().optional(),
  actualWidth: z.number().int().min(SCREEN_MIN_DIMENSION).max(SCREEN_MAX_DIMENSION).nullable().optional(),
  actualHeight: z.number().int().min(SCREEN_MIN_DIMENSION).max(SCREEN_MAX_DIMENSION).nullable().optional(),
  measuredFps: z.number().min(0).max(120).default(0),
  framesSent: z.number().int().min(0).default(0),
  framesDropped: z.number().int().min(0).default(0),
  lastFrameBytes: z.number().int().min(0).max(SCREEN_MAX_FRAME_BYTES).default(0),
  stopReason: z.string().max(120).nullable().optional(),
  privacyNotice: z.string().max(240).optional(),
  updatedAt: z.string().datetime().optional(),
});

export const ScreenErrorPayloadSchema = z.object({
  code: z.enum(/** @type {[string, ...string[]]} */ (errorCodeValues)),
  message: z.string().min(1).max(500),
  recoverable: z.boolean().default(true),
});

export const ScreenControlCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(SCREEN_COMMAND_TYPES.START),
    payload: ScreenSettingsSchema.default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(SCREEN_COMMAND_TYPES.STOP),
    payload: z
      .object({
        reason: z.string().min(1).max(80).default('user_stopped'),
      })
      .default({ reason: 'user_stopped' }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(SCREEN_COMMAND_TYPES.CONFIGURE),
    payload: ScreenConfigurePayloadSchema,
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(SCREEN_COMMAND_TYPES.STATUS),
    payload: z.record(z.unknown()).default({}),
  }),
]);

export function validateScreenSettings(settings) {
  return ScreenSettingsSchema.safeParse(settings);
}

export function validateScreenControlCommand(command) {
  return ScreenControlCommandSchema.safeParse(command);
}

export function validateScreenFrameMetadata(meta) {
  return ScreenFrameMetadataSchema.safeParse(meta);
}

export function validateScreenStatusPayload(status) {
  return ScreenStatusPayloadSchema.safeParse(status);
}

export function validateScreenErrorPayload(errPayload) {
  return ScreenErrorPayloadSchema.safeParse(errPayload);
}
