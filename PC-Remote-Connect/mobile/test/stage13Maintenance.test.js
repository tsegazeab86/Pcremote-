import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERROR_CODES,
  generateIdentityKeyPair,
} from '@pc-remote-connect/shared';
import { probeAgentEndpoint } from '../services/connection/WiFiDiscovery.js';
import { createWiFiTransport } from '../services/connection/WiFiTransport.js';
import { createMobileIdentityManager } from '../services/security/mobileCryptoCore.js';
import {
  checkOptionalReleaseManifest,
  evaluateRuntimeCompatibility,
} from '../services/diagnostics/UpdateCompatibilityService.js';
import {
  createDiagnosticService,
  sanitizeDiagnosticMetadata,
} from '../services/diagnostics/DiagnosticService.js';

function createMemorySecureStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItemAsync: async (k) => (map.has(k) ? map.get(k) : null),
    setItemAsync: async (k, v) => {
      map.set(k, v);
    },
    deleteItemAsync: async (k) => {
      map.delete(k);
    },
  };
}

test('WiFiDiscovery and WiFiTransport reject incompatible protocol MAJOR versions without erasing saved PC trust', async () => {
  const idMgr = createMobileIdentityManager({
    secureStore: createMemorySecureStore(),
    deviceName: 'Test-Pixel',
  });
  const pcKeys = generateIdentityKeyPair();
  await idMgr.saveTrustedPC({
    pcDeviceId: 'pc-saved-1',
    pcName: 'DEV-PC',
    pcPublicKey: pcKeys.publicKey,
    host: '192.168.1.40',
    port: 48720,
    tls: false,
  });

  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      service: 'pc-remote-connect-agent',
      protocolVersion: '2.0.0',
      agentVersion: '2.0.0',
      pcDeviceId: 'pc-saved-1',
      deviceName: 'DEV-PC',
      platform: 'win32',
      host: '192.168.1.40',
      port: 48720,
      tlsEnabled: false,
      pairingActive: false,
      availability: 'ready',
      capabilities: ['touchpad'],
    }),
  });

  const probed = await probeAgentEndpoint({
    host: '192.168.1.40',
    port: 48720,
    fetchFn: mockFetch,
  });
  assert.equal(probed.compatible, false);
  assert.equal(probed.compatibilityReason, 'major_mismatch_upgrade_mobile');

  const wifi = createWiFiTransport({
    identityManager: idMgr,
    fetchFn: mockFetch,
  });
  const connectRes = await wifi.connect({
    host: '192.168.1.40',
    port: 48720,
  });
  assert.equal(connectRes.ok, false);
  assert.equal(connectRes.code, ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION);
  assert.equal(connectRes.messageKey, 'dashboard.errors.protocolUpgradeMobile');

  // Trusted PC record MUST remain intact on version mismatch
  const savedAfter = await idMgr.listTrustedPCs();
  assert.equal(savedAfter.length, 1);
  assert.equal(savedAfter[0].pcDeviceId, 'pc-saved-1');
});

test('UpdateCompatibilityService evaluates runtime versions and parses optional manifests safely', async () => {
  const compat = evaluateRuntimeCompatibility({
    platformOS: 'android',
    platformVersion: 35,
    pcInfo: {
      agentVersion: '1.0.0',
      protocolVersion: '1.0.0',
    },
  });
  assert.equal(compat.appVersion, '1.0.0');
  assert.equal(compat.androidSupported, true);
  assert.equal(compat.protocolCompatible, true);

  const localRes = await checkOptionalReleaseManifest();
  assert.equal(localRes.ok, true);
  assert.equal(localRes.updateAvailable, false);
  assert.equal(localRes.source, 'local_release_metadata');

  const remoteNewer = await checkOptionalReleaseManifest({
    manifestUrl: 'https://updates.example.invalid/manifest.json',
    fetchFn: async () => ({
      ok: true,
      json: async () => ({
        latestAppVersion: '1.1.0',
        latestAgentVersion: '1.1.0',
        releaseNotesSummary: 'Stability improvements.',
      }),
    }),
  });
  assert.equal(remoteNewer.ok, true);
  assert.equal(remoteNewer.updateAvailable, true);
  assert.equal(remoteNewer.latestAppVersion, '1.1.0');

  const badFeed = await checkOptionalReleaseManifest({
    manifestUrl: 'https://updates.example.invalid/manifest.json',
    fetchFn: async () => ({
      ok: true,
      json: async () => ({ latestAppVersion: 'not-semver' }),
    }),
  });
  assert.equal(badFeed.ok, false);
});

test('DiagnosticService scrubs sensitive keys/tokens/IPs and builds privacy-safe bug reports', async () => {
  const scrubbed = sanitizeDiagnosticMetadata({
    password: 'my-secret-password',
    pin: '123456',
    sessionToken: 'super-long-token-value',
    pairingCode: 'XK92M4PQ',
    clipboardText: 'Private bank note',
    screenFrame: 'raw-image-bytes',
    filePayload: 'secret-doc',
    hostIp: 'Connected to 192.168.1.44 cleanly',
    nested: {
      apiKey: 'abc',
      transport: 'wifi',
    },
  });

  assert.equal(scrubbed.password, '[REDACTED]');
  assert.equal(scrubbed.pin, '[REDACTED]');
  assert.equal(scrubbed.sessionToken, '[REDACTED]');
  assert.equal(scrubbed.pairingCode, '[REDACTED]');
  assert.equal(scrubbed.clipboardText, '[REDACTED]');
  assert.equal(scrubbed.screenFrame, '[REDACTED]');
  assert.equal(scrubbed.filePayload, '[REDACTED]');
  assert.equal(scrubbed.hostIp, 'Connected to 192.168.1.xxx cleanly');
  assert.equal(scrubbed.nested.apiKey, '[REDACTED]');
  assert.equal(scrubbed.nested.transport, 'wifi');

  let copiedText = '';
  const diag = createDiagnosticService({
    getClipboard: () => ({
      setStringAsync: async (txt) => {
        copiedText = txt;
      },
    }),
  });

  for (let i = 0; i < 45; i += 1) {
    diag.recordEvent({
      category: 'connection',
      code: 'TRANSPORT_UNAVAILABLE',
      summary: `Event #${i} from 10.0.0.55`,
      meta: { secretKey: 'NEVER_SHOWN', attempt: i },
    });
  }

  // Bounded at 40 events max
  assert.equal(diag.getSanitizedEvents().length, 40);

  const report = diag.buildSanitizedBugReport({
    activeTransport: 'wifi',
    connectionStatus: 'disconnected',
    reproductionSteps: 'Tapped connect when PC IP 192.168.1.77 was asleep',
  });
  const text = diag.formatBugReportText(report);
  assert.equal(text.includes('NEVER_SHOWN'), false);
  assert.equal(text.includes('192.168.1.xxx'), true);
  assert.equal(text.includes('192.168.1.77'), false);

  const copyRes = await diag.copyBugReportToClipboard(report);
  assert.equal(copyRes.ok, true);
  assert.equal(copiedText, text);
});
