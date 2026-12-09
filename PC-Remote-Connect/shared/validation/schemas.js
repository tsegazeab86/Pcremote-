import { z } from 'zod';
import {
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MAX_KEYBOARD_TEXT_LENGTH,
  ALLOWED_MODIFIER_KEYS,
  ALLOWED_SPECIAL_KEYS,
  ALLOWED_FUNCTION_KEYS,
  ALLOWED_SHORTCUT_IDS,
} from '../constants/messageTypes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { CONNECTION_STATUS, TRANSPORT_TYPES } from '../constants/connectionStatus.js';
import { PROTOCOL_VERSION } from '../protocols/protocol.js';
import {
  BrowserCommandSchema,
  ClipboardCommandSchema,
  GamepadCommandSchema,
  LauncherCommandSchema,
  PowerActionCommandSchema,
  PresentationCommandSchema,
} from '../protocols/controllers/Stage10Validation.js';

const messageTypeValues = Object.values(MESSAGE_TYPES);
const errorCodeValues = Object.values(ERROR_CODES);
const statusValues = Object.values(CONNECTION_STATUS);
const transportValues = Object.values(TRANSPORT_TYPES);
const allAllowedKeys = [...ALLOWED_SPECIAL_KEYS, ...ALLOWED_FUNCTION_KEYS, ...ALLOWED_MODIFIER_KEYS];
export const SemVerStringSchema = z.string().regex(/^\d+\.\d+\.\d+$/);

export const MessageEnvelopeSchema = z.object({
  version: SemVerStringSchema,
  id: z.string().min(4).max(128),
  type: z.enum(/** @type {[string, ...string[]]} */ (messageTypeValues)),
  timestamp: z.string().datetime(),
  sessionToken: z.string().min(16).max(512).optional(),
  payload: z.record(z.unknown()).default({}),
});

export const ErrorPayloadSchema = z.object({
  code: z.enum(/** @type {[string, ...string[]]} */ (errorCodeValues)),
  message: z.string().min(1).max(500),
  recoverable: z.boolean().default(true),
});

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('pc-remote-connect-agent'),
  protocolVersion: SemVerStringSchema,
  minSupportedProtocolVersion: SemVerStringSchema.optional(),
  agentVersion: z.string().min(1),
  platform: z.string().min(1),
  controlEnabled: z.boolean(),
  connectionStatus: z.enum(/** @type {[string, ...string[]]} */ (statusValues)),
  supportedTransports: z.array(z.enum(/** @type {[string, ...string[]]} */ (transportValues))),
  capabilities: z.array(z.string().min(1).max(64)).optional(),
  timestamp: z.string().datetime(),
});

export const PCInfoSchema = z.object({
  deviceId: z.string().min(1).max(128),
  deviceName: z.string().min(1).max(128),
  operatingSystem: z.string().min(1).max(64),
  operatingSystemVersion: z.string().min(1).max(64).optional().nullable(),
  agentVersion: z.string().min(1).max(32).optional().nullable(),
  protocolVersion: SemVerStringSchema.optional().nullable(),
  transport: z.enum(/** @type {[string, ...string[]]} */ (transportValues)).optional().nullable(),
  connectionStatus: z.enum(/** @type {[string, ...string[]]} */ (statusValues)),
  cpuUsage: z.number().min(0).max(100).optional().nullable(),
  memoryUsage: z.number().min(0).max(100).optional().nullable(),
  diskUsage: z.number().min(0).max(100).optional().nullable(),
  batteryLevel: z.number().min(0).max(100).optional().nullable(),
  isCharging: z.boolean().optional().nullable(),
  agentStatus: z.string().min(1).max(32).optional().nullable(),
  networkStatus: z.string().min(1).max(64).optional().nullable(),
  uptime: z.number().min(0).optional().nullable(),
  connectionQuality: z.number().int().min(0).max(4).optional().nullable(),
  lastConnectedAt: z.string().datetime().optional().nullable(),
});

export const RecentConnectionSchema = z.object({
  deviceId: z.string().min(1).max(128),
  deviceName: z.string().min(1).max(128),
  preferredTransport: z.enum(/** @type {[string, ...string[]]} */ (transportValues)),
  connectionStatus: z.enum(/** @type {[string, ...string[]]} */ (statusValues)),
  lastConnectedAt: z.string().datetime(),
});

export const SecurityStatusSchema = z.object({
  trusted: z.boolean(),
  activeSession: z.boolean(),
  paired: z.boolean(),
  pairingRequired: z.boolean(),
});

export const MouseMovePayloadSchema = z.object({
  deltaX: z.number().finite().min(-250).max(250),
  deltaY: z.number().finite().min(-250).max(250),
});

export const MouseScrollPayloadSchema = z.object({
  deltaX: z.number().finite().min(-200).max(200),
  deltaY: z.number().finite().min(-200).max(200),
});

export const MouseClickPayloadSchema = z.object({
  button: z.enum(['left', 'right', 'middle']).default('left'),
});

export const MouseCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.MOVE),
    payload: MouseMovePayloadSchema,
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.CLICK),
    payload: MouseClickPayloadSchema.default({ button: 'left' }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.DOUBLE_CLICK),
    payload: z.object({ button: z.literal('left').default('left') }).default({ button: 'left' }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.RIGHT_CLICK),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.MIDDLE_CLICK),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.SCROLL),
    payload: MouseScrollPayloadSchema,
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MOUSE_COMMAND_TYPES.RELEASE_ALL),
    payload: z.object({}).default({}),
  }),
]);

const ModifierArraySchema = z
  .array(z.enum(/** @type {[string, ...string[]]} */ (ALLOWED_MODIFIER_KEYS)))
  .max(4)
  .default([]);

export const KeyboardCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(KEYBOARD_COMMAND_TYPES.TEXT),
    payload: z.object({
      text: z.string().min(1).max(MAX_KEYBOARD_TEXT_LENGTH),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(KEYBOARD_COMMAND_TYPES.KEY),
    payload: z.object({
      key: z.enum(/** @type {[string, ...string[]]} */ (allAllowedKeys)),
      modifiers: ModifierArraySchema,
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(KEYBOARD_COMMAND_TYPES.KEY_DOWN),
    payload: z.object({
      key: z.enum(/** @type {[string, ...string[]]} */ (ALLOWED_MODIFIER_KEYS)),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(KEYBOARD_COMMAND_TYPES.KEY_UP),
    payload: z.object({
      key: z.enum(/** @type {[string, ...string[]]} */ (ALLOWED_MODIFIER_KEYS)),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(KEYBOARD_COMMAND_TYPES.SHORTCUT),
    payload: z.object({
      shortcutId: z.enum(/** @type {[string, ...string[]]} */ (ALLOWED_SHORTCUT_IDS)),
    }),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(KEYBOARD_COMMAND_TYPES.RELEASE_ALL),
    payload: z.object({}).default({}),
  }),
]);

export const MediaCommandSchema = z.discriminatedUnion('type', [
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.PLAY),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.PAUSE),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.TOGGLE),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.PREVIOUS),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.NEXT),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.STOP),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.VOLUME_UP),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.VOLUME_DOWN),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.MUTE),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.UNMUTE),
    payload: z.object({}).default({}),
  }),
  z.object({
    version: z.literal(PROTOCOL_VERSION).default(PROTOCOL_VERSION),
    type: z.literal(MEDIA_COMMAND_TYPES.GET_STATUS),
    payload: z.object({}).default({}),
  }),
]);

export const MediaInfoSchema = z.object({
  title: z.string().min(1).max(256).optional().nullable(),
  artist: z.string().min(1).max(256).optional().nullable(),
  album: z.string().min(1).max(256).optional().nullable(),
  duration: z.number().min(0).optional().nullable(),
  playbackPosition: z.number().min(0).optional().nullable(),
  playbackStatus: z.enum(['playing', 'paused', 'stopped', 'unknown']).optional().nullable(),
  isMuted: z.boolean().optional().nullable(),
  volumeLevel: z.number().min(0).max(100).optional().nullable(),
});

/**
 * Validate an incoming raw protocol envelope safely.
 * @param {unknown} input
 */
export function validateProtocolEnvelope(input) {
  return MessageEnvelopeSchema.safeParse(input);
}

/**
 * Validate health-check payload safely.
 * @param {unknown} input
 */
export function validateHealthResponse(input) {
  return HealthResponseSchema.safeParse(input);
}

/**
 * Validate PC information payload supplied by an authenticated PC Agent.
 * @param {unknown} input
 */
export function validatePCInfo(input) {
  return PCInfoSchema.safeParse(input);
}

/**
 * Validate a logical mouse command payload safely.
 * @param {unknown} input
 */
export function validateMouseCommand(input) {
  return MouseCommandSchema.safeParse(input);
}

/**
 * Validate a logical keyboard command payload safely.
 * @param {unknown} input
 */
export function validateKeyboardCommand(input) {
  return KeyboardCommandSchema.safeParse(input);
}

/**
 * Validate a logical media command payload safely.
 * @param {unknown} input
 */
export function validateMediaCommand(input) {
  return MediaCommandSchema.safeParse(input);
}

/**
 * Validate media status metadata returned by an authenticated PC Agent.
 * @param {unknown} input
 */
export function validateMediaInfo(input) {
  return MediaInfoSchema.safeParse(input);
}

export const QRPairingPayloadSchema = z.object({
  v: z.literal(1),
  protocolVersion: SemVerStringSchema,
  pcDeviceId: z.string().min(4).max(128),
  pcName: z.string().min(1).max(128),
  host: z.string().min(1).max(255),
  port: z.number().int().min(1024).max(65535),
  tls: z.boolean().default(false),
  pairingId: z.string().min(8).max(128),
  pairingCode: z.string().min(6).max(32),
  pcPublicKey: z.string().min(32).max(128),
  expiresAt: z.string().datetime(),
});

export const DiscoveryBeaconSchema = z.object({
  service: z.literal('pc-remote-connect-agent'),
  protocolVersion: SemVerStringSchema,
  minSupportedProtocolVersion: SemVerStringSchema.optional(),
  agentVersion: z.string().min(1).max(32),
  pcDeviceId: z.string().min(4).max(128),
  deviceName: z.string().min(1).max(128),
  platform: z.string().min(1).max(32),
  host: z.string().min(1).max(255),
  port: z.number().int().min(1024).max(65535),
  tlsEnabled: z.boolean(),
  pairingActive: z.boolean(),
  availability: z.enum(['ready', 'busy', 'stopped']),
  capabilities: z.array(z.string().min(1).max(64)).optional(),
});

export const PairRequestPayloadSchema = z.object({
  deviceId: z.string().min(4).max(128),
  deviceName: z.string().min(1).max(128),
  clientPublicKey: z.string().min(32).max(128),
  clientNonce: z.string().min(16).max(128),
  pairingId: z.string().min(8).max(128).optional(),
  pairingCode: z.string().min(6).max(32),
});

export const AuthSessionInitSchema = z.object({
  deviceId: z.string().min(4).max(128),
  clientNonce: z.string().min(16).max(128),
});

export const AuthSessionProveSchema = z.object({
  deviceId: z.string().min(4).max(128),
  challengeId: z.string().min(8).max(128),
  proof: z.string().min(16).max(128),
});

export const EncryptedEnvelopePayloadSchema = z.object({
  v: z.literal(1),
  n: z.string().min(16).max(64),
  c: z.string().min(16).max(65536),
});

export const RemoteControlCommandSchema = z.union([
  MouseCommandSchema,
  KeyboardCommandSchema,
  MediaCommandSchema,
  ClipboardCommandSchema,
  PresentationCommandSchema,
  BrowserCommandSchema,
  LauncherCommandSchema,
  GamepadCommandSchema,
  PowerActionCommandSchema,
]);

export function validateQRPairingPayload(input) {
  return QRPairingPayloadSchema.safeParse(input);
}

export function validateDiscoveryBeacon(input) {
  return DiscoveryBeaconSchema.safeParse(input);
}

export function validatePairRequestPayload(input) {
  return PairRequestPayloadSchema.safeParse(input);
}

export function validateEncryptedEnvelopePayload(input) {
  return EncryptedEnvelopePayloadSchema.safeParse(input);
}

export function validateRemoteControlCommand(input) {
  return RemoteControlCommandSchema.safeParse(input);
}


