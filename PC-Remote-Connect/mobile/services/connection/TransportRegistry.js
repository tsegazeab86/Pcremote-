export const TRANSPORT_AVAILABILITY = Object.freeze({
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  NOT_AVAILABLE: 'NOT_AVAILABLE',
  READY: 'READY',
  CONNECTED: 'CONNECTED',
});

export class TransportRegistry {
  constructor() {
    this._transports = new Map();
  }

  /**
   * Register a transport implementation matching the Transport contract.
   * @param {object} transport
   */
  register(transport) {
    if (!transport || typeof transport.id !== 'string') {
      throw new Error('Transport must define a string id');
    }
    const requiredMethods = ['isAvailable', 'discover', 'connect', 'disconnect', 'getStatus'];
    for (const method of requiredMethods) {
      if (typeof transport[method] !== 'function') {
        throw new Error(`Transport "${transport.id}" is missing required method "${method}()"`);
      }
    }
    this._transports.set(transport.id, transport);
    return this;
  }

  get(id) {
    return this._transports.get(id) || null;
  }

  list() {
    return Array.from(this._transports.values());
  }
}
