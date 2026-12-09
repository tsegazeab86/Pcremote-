import { CONNECTION_STATUS } from '@pc-remote-connect/shared';

export { CONNECTION_STATUS };

export const VALID_TRANSITIONS = Object.freeze({
  [CONNECTION_STATUS.DISCONNECTED]: [
    CONNECTION_STATUS.DISCOVERING,
    CONNECTION_STATUS.PAIRING,
    CONNECTION_STATUS.CONNECTING,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.DISCOVERING]: [
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.PAIRING,
    CONNECTION_STATUS.CONNECTING,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.PAIRING]: [
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.CONNECTING,
    CONNECTION_STATUS.AUTHENTICATING,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.CONNECTING]: [
    CONNECTION_STATUS.AUTHENTICATING,
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.AUTHENTICATING]: [
    CONNECTION_STATUS.CONNECTED,
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.CONNECTED]: [
    CONNECTION_STATUS.RECONNECTING,
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.RECONNECTING]: [
    CONNECTION_STATUS.CONNECTING,
    CONNECTION_STATUS.AUTHENTICATING,
    CONNECTION_STATUS.CONNECTED,
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.FAILED,
  ],
  [CONNECTION_STATUS.FAILED]: [
    CONNECTION_STATUS.DISCONNECTED,
    CONNECTION_STATUS.DISCOVERING,
    CONNECTION_STATUS.PAIRING,
    CONNECTION_STATUS.CONNECTING,
  ],
});

/**
 * Check whether a connection state transition is permitted.
 * @param {string} fromStatus
 * @param {string} toStatus
 */
export function canTransition(fromStatus, toStatus) {
  if (fromStatus === toStatus) return true;
  const allowed = VALID_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

/**
 * Validate and return target state, throwing a controlled error on invalid transitions.
 * @param {string} fromStatus
 * @param {string} toStatus
 */
export function assertValidTransition(fromStatus, toStatus) {
  if (!canTransition(fromStatus, toStatus)) {
    throw new Error(`Invalid connection state transition: ${fromStatus} -> ${toStatus}`);
  }
  return toStatus;
}
