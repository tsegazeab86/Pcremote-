import { MESSAGE_TYPES } from '../constants/messageTypes.js';
import { CONNECTION_STATUS, TRANSPORT_TYPES } from '../constants/connectionStatus.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

export const PROTOCOL_VERSION = '1.0.0';
export const DEFAULT_WIFI_PORT = 48720;
export const DEFAULT_HEALTH_HOST = '127.0.0.1';

/**
 * Create a standardized protocol envelope without executing side effects.
 * @param {string} type
 * @param {Record<string, unknown>} payload
 * @param {{ id?: string, sessionToken?: string }} [meta]
 */
export function createProtocolEnvelope(type, payload = {}, meta = {}) {
  return {
    version: PROTOCOL_VERSION,
    id: meta.id || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    type,
    timestamp: new Date().toISOString(),
    ...(meta.sessionToken ? { sessionToken: meta.sessionToken } : {}),
    payload,
  };
}

export { MESSAGE_TYPES, CONNECTION_STATUS, TRANSPORT_TYPES, ERROR_CODES };
