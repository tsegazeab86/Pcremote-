import { PROTOCOL_VERSION } from './protocol.js';

export const APP_RELEASE_VERSION = '1.0.0';
export const MIN_SUPPORTED_PROTOCOL_VERSION = '1.0.0';
export const MAX_SUPPORTED_PROTOCOL_VERSION = '1.999.999';

export const PROTOCOL_CAPABILITIES = Object.freeze([
  'touchpad',
  'keyboard',
  'media',
  'screenPreviewWifi',
  'bleTransport',
  'voice',
  'filesWifi',
  'clipboard',
  'presentation',
  'browser',
  'launcher',
  'gamepad',
  'monitor',
  'power',
]);

export const SUPPORTED_PLATFORM_BASELINES = Object.freeze({
  androidMinApi: 29,
  androidTargetLabel: 'Android 10+ (API 29+)',
  expoSdk: '53',
  windowsTargets: ['Windows 10 (x64)', 'Windows 11 (x64)'],
  nodeMinMajor: 20,
});

const SEMVER_RX = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * Parse a strict MAJOR.MINOR.PATCH Semantic Version string.
 * @param {unknown} versionStr
 * @returns {{ major: number, minor: number, patch: number, raw: string } | null}
 */
export function parseSemVer(versionStr) {
  if (typeof versionStr !== 'string') return null;
  const match = SEMVER_RX.exec(versionStr.trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    raw: versionStr.trim(),
  };
}

/**
 * Compare two SemVer strings. Returns -1, 0, 1, or null if invalid.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {-1 | 0 | 1 | null}
 */
export function compareSemVer(a, b) {
  const pa = parseSemVer(a);
  const pb = parseSemVer(b);
  if (!pa || !pb) return null;
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
  return 0;
}

/**
 * Check whether a remote protocol version is compatible with the local protocol rules.
 * Same MAJOR (within supported range) is compatible; MAJOR mismatches are explicitly blocked.
 * @param {unknown} remoteVersion
 * @param {string} [localVersion]
 */
export function isProtocolCompatible(remoteVersion, localVersion = PROTOCOL_VERSION) {
  const remote = parseSemVer(remoteVersion);
  const local = parseSemVer(localVersion);

  if (!remote || !local) {
    return {
      compatible: false,
      reason: 'invalid_version',
      remoteVersion: typeof remoteVersion === 'string' ? remoteVersion : String(remoteVersion || ''),
      localVersion,
      message: 'Invalid or unrecognized protocol version format.',
    };
  }

  if (remote.major > local.major) {
    return {
      compatible: false,
      reason: 'major_mismatch_upgrade_mobile',
      remoteVersion: remote.raw,
      localVersion: local.raw,
      message: `Remote protocol v${remote.raw} requires updating PC Remote Connect Android app (local v${local.raw}).`,
    };
  }

  if (remote.major < local.major || compareSemVer(remote.raw, MIN_SUPPORTED_PROTOCOL_VERSION) < 0) {
    return {
      compatible: false,
      reason: 'major_mismatch_upgrade_agent',
      remoteVersion: remote.raw,
      localVersion: local.raw,
      message: `Remote protocol v${remote.raw} is outdated. Update Windows PC Agent to v${local.raw} (minimum supported v${MIN_SUPPORTED_PROTOCOL_VERSION}).`,
    };
  }

  return {
    compatible: true,
    reason: 'compatible',
    remoteVersion: remote.raw,
    localVersion: local.raw,
    message: `Protocol v${remote.raw} is compatible with v${local.raw}.`,
  };
}

/**
 * Intersect remote and local protocol capabilities.
 * When a legacy 1.0.x peer omits `capabilities`, default safely to `localCaps`.
 * @param {unknown} remoteCaps
 * @param {readonly string[]} [localCaps]
 * @returns {string[]}
 */
export function negotiateCapabilities(remoteCaps, localCaps = PROTOCOL_CAPABILITIES) {
  if (!Array.isArray(remoteCaps) || remoteCaps.length === 0) {
    return [...localCaps];
  }
  const remoteSet = new Set(remoteCaps.filter((c) => typeof c === 'string'));
  return localCaps.filter((cap) => remoteSet.has(cap));
}
