const REDACTED_KEYS = new Set([
  'text',
  'secret',
  'secretkey',
  'privatekey',
  'sharedkey',
  'sharedsecret',
  'sessionkey',
  'sessiontoken',
  'pairingcode',
  'token',
  'proof',
  'password',
  'ciphertext',
  'c',
  'n',
  'clientpublickey',
  'pcpublickey',
  'admincsrf',
]);

const securityEventBuffer = [];
const MAX_SECURITY_EVENTS = 100;

export function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  if (Array.isArray(meta)) return meta.map((item) => sanitizeMeta(item));

  const out = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = '[REDACTED]';
    } else if (value && typeof value === 'object') {
      out[key] = sanitizeMeta(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export function recordSecurityEvent(event) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    level: event.level || 'info',
    type: event.type || 'SECURITY_EVENT',
    message: event.message || '',
    meta: event.meta ? sanitizeMeta(event.meta) : undefined,
  };
  securityEventBuffer.unshift(entry);
  if (securityEventBuffer.length > MAX_SECURITY_EVENTS) {
    securityEventBuffer.length = MAX_SECURITY_EVENTS;
  }
  return entry;
}

export function getRecentSecurityEvents(limit = 30) {
  return securityEventBuffer.slice(0, limit);
}

export function clearSecurityEvents() {
  securityEventBuffer.length = 0;
}

/**
 * Minimal structured console logger for PC Agent with automatic secret and private-text redaction.
 */
export function createLogger(scope = 'pc-agent') {
  return {
    info(message, meta) {
      const safeMeta = meta ? sanitizeMeta(meta) : null;
      const suffix = safeMeta ? ` ${JSON.stringify(safeMeta)}` : '';
      console.log(`[${new Date().toISOString()}] [INFO] [${scope}] ${message}${suffix}`);
    },
    warn(message, meta) {
      const safeMeta = meta ? sanitizeMeta(meta) : null;
      const suffix = safeMeta ? ` ${JSON.stringify(safeMeta)}` : '';
      console.warn(`[${new Date().toISOString()}] [WARN] [${scope}] ${message}${suffix}`);
    },
    error(message, meta) {
      const safeMeta = meta ? sanitizeMeta(meta) : null;
      const suffix = safeMeta ? ` ${JSON.stringify(safeMeta)}` : '';
      console.error(`[${new Date().toISOString()}] [ERROR] [${scope}] ${message}${suffix}`);
    },
  };
}
