import { ERROR_CODES, TRANSPORT_TYPES } from '@pc-remote-connect/shared';

/**
 * Verifies OS capture capability, active session authorization, and Wi-Fi-only policy.
 * Never bypasses Windows lock screen / UAC security boundaries.
 */
export class ScreenPermissions {
  constructor({ deviceRegistry, captureService, platform = process.platform } = {}) {
    this.deviceRegistry = deviceRegistry;
    this.captureService = captureService;
    this.platform = platform;
  }

  getCapabilitySummary() {
    const captureCaps = this.captureService?.getCapabilities?.() || {
      supported: this.platform === 'win32',
      reason: this.platform === 'win32' ? null : `Desktop capture requires Windows 10/11 (current: ${this.platform}).`,
    };

    return {
      supported: Boolean(captureCaps.supported),
      platform: this.platform,
      supportedEncodings: ['jpeg', 'webp'],
      reason: captureCaps.reason || null,
      privacyNotice:
        'Screen preview is view-only, unrecorded, and restricted to paired Wi-Fi sessions. Close sensitive windows before sharing.',
    };
  }

  authorizeStreamRequest(session) {
    if (!session || session.revoked) {
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Authenticated session required to view PC screen.',
      };
    }

    if (session.transport && session.transport !== TRANSPORT_TYPES.WIFI) {
      return {
        ok: false,
        code: ERROR_CODES.SCREEN_WIFI_REQUIRED,
        message: 'Live screen preview requires a Wi-Fi connection. Bluetooth cannot stream continuous screen video.',
      };
    }

    if (this.deviceRegistry && !this.deviceRegistry.getTrustedDevice(session.deviceId)) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REQUIRED,
        message: 'Device trust was revoked on the Windows PC.',
      };
    }

    const caps = this.getCapabilitySummary();
    if (!caps.supported) {
      return {
        ok: false,
        code: ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
        message: caps.reason || 'Windows desktop screen capture is unavailable on this host.',
      };
    }

    return { ok: true, capabilities: caps };
  }
}
