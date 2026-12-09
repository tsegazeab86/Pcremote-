/**
 * Canonical connection lifecycle states shared by Android Mobile App and Windows PC Agent.
 */
export const CONNECTION_STATUS = Object.freeze({
  DISCONNECTED: 'DISCONNECTED',
  DISCOVERING: 'DISCOVERING',
  PAIRING: 'PAIRING',
  CONNECTING: 'CONNECTING',
  AUTHENTICATING: 'AUTHENTICATING',
  CONNECTED: 'CONNECTED',
  RECONNECTING: 'RECONNECTING',
  FAILED: 'FAILED',
});

export const TRANSPORT_TYPES = Object.freeze({
  WIFI: 'WIFI',
  BLUETOOTH: 'BLUETOOTH',
  AUTO: 'AUTO',
});
