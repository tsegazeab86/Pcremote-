import { PROTOCOL_VERSION } from '../protocol.js';

export const BLE_ADAPTER_STATES = Object.freeze({
  POWERED_ON: 'poweredOn',
  POWERED_OFF: 'poweredOff',
  UNAUTHORIZED: 'unauthorized',
  UNSUPPORTED: 'unsupported',
  RESETTING: 'resetting',
  UNKNOWN: 'unknown',
});

export const BLE_PERMISSION_STATES = Object.freeze({
  GRANTED: 'granted',
  DENIED: 'denied',
  BLOCKED: 'blocked',
  PROMPT_REQUIRED: 'prompt_required',
  UNAVAILABLE: 'unavailable',
});

/**
 * Build public, non-sensitive BLE GATT status metadata read from BLE_STATUS_CHAR_UUID.
 * Never exposes pairing codes, private keys, session keys, or internal tokens.
 */
export function buildBleStatusPayload({
  pcDeviceId,
  pcName,
  availability = 'ready',
  pairingActive = false,
}) {
  return {
    service: 'pc-remote-connect-ble',
    protocolVersion: PROTOCOL_VERSION,
    pcDeviceId,
    deviceName: pcName,
    availability,
    pairingActive: Boolean(pairingActive),
  };
}

/**
 * Convert BLE RSSI (dBm) into a 0–4 Signal Quality bar count for UI display.
 */
export function rssiToConnectionQuality(rssi) {
  if (typeof rssi !== 'number' || !Number.isFinite(rssi)) return null;
  if (rssi >= -55) return 4;
  if (rssi >= -68) return 3;
  if (rssi >= -80) return 2;
  if (rssi >= -94) return 1;
  return 0;
}
