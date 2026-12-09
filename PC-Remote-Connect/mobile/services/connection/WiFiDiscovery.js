import {
  DEFAULT_WIFI_PORT,
  ERROR_CODES,
  PROTOCOL_VERSION,
  isProtocolCompatible,
  negotiateCapabilities,
  validateDiscoveryBeacon,
} from '@pc-remote-connect/shared';

const PRIVATE_V4_PATTERNS = [
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/,
];

export function isPrivateLanIPv4(ip) {
  if (typeof ip !== 'string') return false;
  return PRIVATE_V4_PATTERNS.some((rx) => rx.test(ip));
}

export function isAllowedLocalHost(host) {
  return isPrivateLanIPv4(host) || host === '127.0.0.1' || host === 'localhost';
}

/**
 * Probe a single local PC Agent `/discover` endpoint safely without scanning external networks.
 */
export async function probeAgentEndpoint({
  host,
  port = DEFAULT_WIFI_PORT,
  tls = false,
  timeoutMs = 450,
  fetchFn = globalThis.fetch,
}) {
  if (!isAllowedLocalHost(host) || typeof fetchFn !== 'function') {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const scheme = tls ? 'https' : 'http';
    const response = await fetchFn(`${scheme}://${host}:${port}/discover`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response || !response.ok) return null;
    const json = await response.json();
    const parsed = validateDiscoveryBeacon(json);
    if (!parsed.success) return null;

    const compat = isProtocolCompatible(parsed.data.protocolVersion, PROTOCOL_VERSION);
    return {
      ...parsed.data,
      // Prefer the reachable IP we actually connected to
      host,
      port: Number(port),
      compatible: compat.compatible,
      compatibilityReason: compat.reason,
      compatibilityMessage: compat.message,
      negotiatedCapabilities: negotiateCapabilities(parsed.data.capabilities),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Discover PC Agents on the active local /24 Wi-Fi subnet plus any saved hosts.
 * Never invents devices and never scans public/external IP ranges.
 */
export async function discoverLocalPCAgents({
  localIpAddress,
  port = DEFAULT_WIFI_PORT,
  knownHosts = [],
  timeoutMs = 420,
  batchSize = 32,
  fetchFn = globalThis.fetch,
}) {
  const candidates = new Set();

  for (const h of knownHosts) {
    if (isAllowedLocalHost(h)) candidates.add(h);
  }

  if (localIpAddress && isPrivateLanIPv4(localIpAddress)) {
    const parts = localIpAddress.split('.');
    const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
    const selfLastOctet = Number(parts[3]);
    for (let octet = 1; octet <= 254; octet += 1) {
      if (octet !== selfLastOctet) {
        candidates.add(`${prefix}.${octet}`);
      }
    }
  } else if (localIpAddress === '127.0.0.1' || localIpAddress === 'localhost') {
    candidates.add('127.0.0.1');
  }

  if (candidates.size === 0) {
    return {
      ok: false,
      devices: [],
      code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
      messageKey: 'dashboard.errors.wifiNetworkRequired',
    };
  }

  const hostList = Array.from(candidates);
  const foundMap = new Map();

  for (let i = 0; i < hostList.length; i += batchSize) {
    const batch = hostList.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((host) =>
        probeAgentEndpoint({
          host,
          port,
          timeoutMs,
          fetchFn,
        })
      )
    );
    for (const dev of results) {
      if (dev && !foundMap.has(dev.pcDeviceId)) {
        foundMap.set(dev.pcDeviceId, dev);
      }
    }
  }

  return {
    ok: true,
    devices: Array.from(foundMap.values()),
  };
}
