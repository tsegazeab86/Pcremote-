import os from 'node:os';

const PRIVATE_V4_PATTERNS = [
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/,
];

export function isPrivateLanIPv4(ip) {
  if (typeof ip !== 'string') return false;
  return PRIVATE_V4_PATTERNS.some((rx) => rx.test(ip));
}

export function isLoopbackAddress(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

export function normalizeRemoteIp(remoteAddress) {
  if (!remoteAddress || typeof remoteAddress !== 'string') return 'unknown';
  if (remoteAddress.startsWith('::ffff:')) {
    return remoteAddress.slice(7);
  }
  return remoteAddress;
}

/**
 * List local non-internal IPv4 network interfaces ordered by likelihood of being Wi-Fi / Ethernet LAN.
 */
export function getLocalLanInterfaces() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (!isPrivateLanIPv4(addr.address)) continue;

      const lower = name.toLowerCase();
      const isVirtual =
        lower.includes('vethernet') ||
        lower.includes('vmware') ||
        lower.includes('virtualbox') ||
        lower.includes('docker') ||
        lower.includes('wsl') ||
        lower.includes('loopback');

      const priority = lower.includes('wi-fi') || lower.includes('wlan') || lower.includes('wifi')
        ? 0
        : lower.includes('eth') || lower.includes('en')
        ? 1
        : isVirtual
        ? 4
        : 2;

      candidates.push({
        name,
        address: addr.address,
        netmask: addr.netmask,
        priority,
      });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates;
}

export function resolvePrimaryLanAddress(preferredHost) {
  if (preferredHost && (isPrivateLanIPv4(preferredHost) || isLoopbackAddress(preferredHost))) {
    return preferredHost;
  }
  const lanList = getLocalLanInterfaces();
  if (lanList.length > 0) {
    return lanList[0].address;
  }
  return '127.0.0.1';
}
