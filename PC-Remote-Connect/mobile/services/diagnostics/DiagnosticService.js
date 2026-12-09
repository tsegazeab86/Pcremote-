import { evaluateRuntimeCompatibility } from './UpdateCompatibilityService.js';

const MAX_DIAGNOSTIC_EVENTS = 40;
const SENSITIVE_KEY_RX =
  /password|pass|pin|secret|token|key|pairing|code|nonce|proof|clipboard|screen|frame|file|base64|text|payload|uri|auth|cookie|body/i;

function scrubString(value) {
  let clean = String(value || '')
    // Redact anything looking like a bearer token, long base64 blob, or pairing code
    .replace(/[A-Za-z0-9+/=_-]{36,}/g, '[REDACTED]')
    // Mask local IPv4 host octets cleanly while keeping subnet shape
    .replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})\b/g, '$1.xxx');
  if (clean.length > 140) {
    clean = `${clean.slice(0, 137)}...`;
  }
  return clean;
}

/**
 * Recursively removes sensitive keys and truncates/redacts string metadata.
 * Never retains passwords, PINs, tokens, clipboard text, screens, or file contents.
 * @param {unknown} raw
 * @param {number} [depth]
 */
export function sanitizeDiagnosticMetadata(raw, depth = 0) {
  if (raw === null || raw === undefined) return null;
  if (depth > 2) return '[TRUNCATED]';
  if (typeof raw === 'number' || typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') return scrubString(raw);
  if (Array.isArray(raw)) {
    return raw.slice(0, 8).map((item) => sanitizeDiagnosticMetadata(item, depth + 1));
  }
  if (typeof raw === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(raw)) {
      if (SENSITIVE_KEY_RX.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeDiagnosticMetadata(val, depth + 1);
      }
    }
    return out;
  }
  return String(typeof raw);
}

function defaultClipboardLoader() {
  try {
    return require('expo-clipboard');
  } catch {
    return null;
  }
}

export function createDiagnosticService(options = {}) {
  const getClipboard = options.getClipboard || defaultClipboardLoader;
  /** @type {Array<{ timestamp: string, category: string, code: string | null, summary: string, meta?: object }>} */
  const events = [];

  function recordEvent({ category = 'app', code = null, summary = '', meta = null } = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      category: scrubString(category),
      code: code ? scrubString(code) : null,
      summary: scrubString(summary),
      ...(meta ? { meta: sanitizeDiagnosticMetadata(meta) } : {}),
    };
    events.unshift(entry);
    if (events.length > MAX_DIAGNOSTIC_EVENTS) {
      events.length = MAX_DIAGNOSTIC_EVENTS;
    }
    return entry;
  }

  function getSanitizedEvents() {
    return events.map((e) => ({ ...e }));
  }

  function clearEvents() {
    events.length = 0;
  }

  function buildSanitizedBugReport({
    pcInfo = null,
    activeTransport = null,
    connectionStatus = 'disconnected',
    lastError = null,
    bluetoothCapabilities = null,
    reproductionSteps = '',
    platformOS = 'android',
    platformVersion = null,
  } = {}) {
    const compat = evaluateRuntimeCompatibility({
      platformOS,
      platformVersion,
      pcInfo,
    });

    const report = {
      reportSchemaVersion: 1,
      generatedAt: new Date().toISOString(),
      privacyPolicy:
        'Sanitized user-shared report. Excludes passwords, PINs, auth tokens, pairing codes, clipboard text, screen frames, and private files.',
      appVersion: compat.appVersion,
      protocolVersion: compat.protocolVersion,
      pcAgentVersion: compat.remoteAgentVersion || 'not_connected',
      androidVersion:
        platformOS === 'android'
          ? `Android API ${platformVersion ?? 'unknown'}`
          : `${platformOS} (${platformVersion ?? 'runtime'})`,
      windowsVersion: pcInfo?.operatingSystemVersion || pcInfo?.operatingSystem || 'not_connected',
      connectionTransport: activeTransport || 'none',
      connectionStatus,
      bluetoothState: bluetoothCapabilities?.adapterState || 'unknown',
      errorCategory: lastError?.code || 'none',
      reproductionSteps: scrubString(reproductionSteps || 'Not provided'),
      sanitizedEvents: getSanitizedEvents(),
    };

    return report;
  }

  function formatBugReportText(report) {
    return JSON.stringify(report, null, 2);
  }

  async function copyBugReportToClipboard(report) {
    const clip = getClipboard();
    if (!clip || typeof clip.setStringAsync !== 'function') {
      return { ok: false, reason: 'clipboard_unavailable' };
    }
    const text = typeof report === 'string' ? report : formatBugReportText(report);
    await clip.setStringAsync(text);
    return { ok: true, byteLength: text.length };
  }

  return {
    recordEvent,
    getSanitizedEvents,
    clearEvents,
    buildSanitizedBugReport,
    formatBugReportText,
    copyBugReportToClipboard,
  };
}

export const diagnosticService = createDiagnosticService();
