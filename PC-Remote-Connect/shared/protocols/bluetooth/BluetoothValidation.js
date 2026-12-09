import { z } from 'zod';
import { PROTOCOL_VERSION } from '../protocol.js';
import { BLE_ADAPTER_STATES, BLE_PERMISSION_STATES } from './BluetoothMessages.js';
import { validateProtocolEnvelope, validateRemoteControlCommand } from '../../validation/schemas.js';

export const BlePublicStatusSchema = z.object({
  service: z.literal('pc-remote-connect-ble'),
  protocolVersion: z.literal(PROTOCOL_VERSION),
  pcDeviceId: z.string().min(4).max(128),
  deviceName: z.string().min(1).max(128),
  availability: z.enum(['ready', 'busy', 'stopped']),
  pairingActive: z.boolean(),
});

export const BleAdapterStatusSchema = z.object({
  available: z.boolean(),
  supported: z.boolean(),
  runtimeSupported: z.boolean(),
  adapterState: z.enum([
    BLE_ADAPTER_STATES.POWERED_ON,
    BLE_ADAPTER_STATES.POWERED_OFF,
    BLE_ADAPTER_STATES.UNAUTHORIZED,
    BLE_ADAPTER_STATES.UNSUPPORTED,
    BLE_ADAPTER_STATES.RESETTING,
    BLE_ADAPTER_STATES.UNKNOWN,
  ]),
  permissionState: z.enum([
    BLE_PERMISSION_STATES.GRANTED,
    BLE_PERMISSION_STATES.DENIED,
    BLE_PERMISSION_STATES.BLOCKED,
    BLE_PERMISSION_STATES.PROMPT_REQUIRED,
    BLE_PERMISSION_STATES.UNAVAILABLE,
  ]),
  reason: z.string().max(256).optional().nullable(),
});

export function validateBlePublicStatus(input) {
  return BlePublicStatusSchema.safeParse(input);
}

export function validateBleAdapterStatus(input) {
  return BleAdapterStatusSchema.safeParse(input);
}

/**
 * Validate reassembled BLE frame against shared protocol envelope and command allowlists.
 */
export function validateBleProtocolFrame(input) {
  const envelopeCheck = validateProtocolEnvelope(input);
  if (!envelopeCheck.success) {
    return envelopeCheck;
  }
  return envelopeCheck;
}

export { validateRemoteControlCommand };
