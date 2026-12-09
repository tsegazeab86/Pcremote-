import { z } from 'zod';
import {
  APP_RELEASE_VERSION,
  PROTOCOL_VERSION,
  SUPPORTED_PLATFORM_BASELINES,
  compareSemVer,
  isProtocolCompatible,
} from '@pc-remote-connect/shared';

const ReleaseManifestSchema = z.object({
  latestAppVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  latestAgentVersion: z.string().regex(/^\d+\.\d+\.\d+$/).optional(),
  minCompatibleProtocolVersion: z.string().regex(/^\d+\.\d+\.\d+$/).optional(),
  releaseNotesSummary: z.string().max(500).optional(),
  installUrl: z.string().url().optional(),
});

/**
 * Evaluate local Android app, protocol, and connected PC Agent compatibility cleanly.
 * @param {{ platformOS?: string, platformVersion?: string | number, pcInfo?: object | null, lastCompatibility?: object | null }} [context]
 */
export function evaluateRuntimeCompatibility(context = {}) {
  const platformOS = context.platformOS || 'android';
  const rawPlatformVer = context.platformVersion;
  const androidApi =
    platformOS === 'android' && typeof rawPlatformVer === 'number'
      ? rawPlatformVer
      : platformOS === 'android' && typeof rawPlatformVer === 'string'
      ? Number.parseInt(rawPlatformVer, 10)
      : null;

  const androidSupported =
    platformOS !== 'android' ||
    androidApi === null ||
    Number.isNaN(androidApi) ||
    androidApi >= SUPPORTED_PLATFORM_BASELINES.androidMinApi;

  const remoteAgentVersion = context.pcInfo?.agentVersion || null;
  const remoteProtocolVersion = context.pcInfo?.protocolVersion || null;
  const protocolCheck = remoteProtocolVersion
    ? isProtocolCompatible(remoteProtocolVersion, PROTOCOL_VERSION)
    : context.lastCompatibility || {
        compatible: true,
        reason: 'not_connected',
        message: 'Protocol compatibility will be verified upon connection.',
      };

  return {
    appVersion: APP_RELEASE_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    expoSdk: SUPPORTED_PLATFORM_BASELINES.expoSdk,
    androidTargetLabel: SUPPORTED_PLATFORM_BASELINES.androidTargetLabel,
    androidApi,
    androidSupported,
    remoteAgentVersion,
    remoteProtocolVersion,
    protocolCompatible: Boolean(protocolCheck.compatible),
    protocolMessage: protocolCheck.message,
    updateChannelNote:
      'Updates are user-initiated only. Install newer APK builds manually via Android package installer or Expo EAS release artifacts—never silently.',
  };
}

/**
 * Optional user-triggered check against a static release manifest JSON URL.
 * Validates schema with Zod and NEVER auto-downloads or auto-installs APKs.
 */
export async function checkOptionalReleaseManifest({ manifestUrl, fetchFn = globalThis.fetch } = {}) {
  if (!manifestUrl || typeof fetchFn !== 'function') {
    return {
      ok: true,
      updateAvailable: false,
      currentAppVersion: APP_RELEASE_VERSION,
      latestAppVersion: APP_RELEASE_VERSION,
      source: 'local_release_metadata',
      message: 'No external release feed configured; running v' + APP_RELEASE_VERSION + '.',
    };
  }

  try {
    const res = await fetchFn(manifestUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res || !res.ok) {
      return {
        ok: false,
        updateAvailable: false,
        currentAppVersion: APP_RELEASE_VERSION,
        message: 'Unable to fetch release metadata feed.',
      };
    }
    const parsed = ReleaseManifestSchema.safeParse(await res.json());
    if (!parsed.success) {
      return {
        ok: false,
        updateAvailable: false,
        currentAppVersion: APP_RELEASE_VERSION,
        message: 'Release metadata feed failed format validation.',
      };
    }

    const cmp = compareSemVer(parsed.data.latestAppVersion, APP_RELEASE_VERSION);
    return {
      ok: true,
      updateAvailable: cmp !== null && cmp > 0,
      currentAppVersion: APP_RELEASE_VERSION,
      latestAppVersion: parsed.data.latestAppVersion,
      latestAgentVersion: parsed.data.latestAgentVersion || null,
      releaseNotesSummary: parsed.data.releaseNotesSummary || null,
      installUrl: parsed.data.installUrl || null,
      source: 'manifest',
    };
  } catch {
    return {
      ok: false,
      updateAvailable: false,
      currentAppVersion: APP_RELEASE_VERSION,
      message: 'Offline or unable to contact update metadata endpoint.',
    };
  }
}
