import {
  AuthSessionInitSchema,
  AuthSessionProveSchema,
  ERROR_CODES,
  verifyAuthProof,
  computeAuthProof,
} from '@pc-remote-connect/shared';
import { recordSecurityEvent } from '../utils/logger.js';

/**
 * Handles trusted-device challenge-response authentication over WebSocket.
 * Never trusts devices by IP address alone.
 */
export class AuthenticationService {
  constructor({ deviceRegistry, sessionManager, rateLimiter, config }) {
    this.deviceRegistry = deviceRegistry;
    this.sessionManager = sessionManager;
    this.rateLimiter = rateLimiter;
    this.config = config;
  }

  beginSessionHandshake(rawPayload, clientMeta) {
    const rate = this.rateLimiter.consume(
      `auth:${clientMeta.remoteIp}`,
      this.config.authRateLimitMax,
      this.config.authRateLimitWindowMs
    );
    if (!rate.allowed) {
      recordSecurityEvent({
        level: 'warn',
        type: 'AUTH_RATE_LIMITED',
        message: 'Too many authentication attempts from client',
        meta: { remoteIp: clientMeta.remoteIp },
      });
      return {
        ok: false,
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Too many authentication attempts. Try again shortly.',
      };
    }

    const parsed = AuthSessionInitSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Invalid authentication init payload',
      };
    }

    const { deviceId, clientNonce } = parsed.data;
    const trustedDevice = this.deviceRegistry.getTrustedDevice(deviceId);
    if (!trustedDevice) {
      recordSecurityEvent({
        level: 'warn',
        type: 'UNTRUSTED_DEVICE_AUTH',
        message: 'Rejected authentication from untrusted or revoked device',
        meta: { deviceId, remoteIp: clientMeta.remoteIp },
      });
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REQUIRED,
        message: 'Device is not trusted or was revoked. Pair again using QR code.',
      };
    }

    const challenge = this.sessionManager.createChallenge({
      deviceId: trustedDevice.deviceId,
      clientPublicKey: trustedDevice.clientPublicKey,
      clientNonce,
      pcSecretKey: this.deviceRegistry.getSecretKey(),
      connectionRef: clientMeta.ws,
    });

    return {
      ok: true,
      challengeId: challenge.challengeId,
      serverNonce: challenge.serverNonce,
      expiresAt: challenge.expiresAt,
      pcDeviceId: this.deviceRegistry.getPublicIdentity().pcDeviceId,
      pcPublicKey: this.deviceRegistry.getPublicIdentity().pcPublicKey,
    };
  }

  completeSessionHandshake(rawPayload, clientMeta) {
    const parsed = AuthSessionProveSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Invalid authentication proof payload',
      };
    }

    const { deviceId, challengeId, proof } = parsed.data;
    const consumed = this.sessionManager.consumeChallenge(challengeId, deviceId);
    if (!consumed.ok) {
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: consumed.reason,
      };
    }

    const { challenge } = consumed;
    if (challenge.connectionRef !== clientMeta.ws) {
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Challenge bound to a different socket connection',
      };
    }

    const valid = verifyAuthProof(
      challenge.candidateSessionKey,
      'client',
      challenge.serverNonce,
      proof
    );

    if (!valid) {
      recordSecurityEvent({
        level: 'warn',
        type: 'AUTH_PROOF_FAILED',
        message: 'Client authentication proof failed cryptographic verification',
        meta: { deviceId, remoteIp: clientMeta.remoteIp },
      });
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Authentication proof failed',
      };
    }

    const trustedDevice = this.deviceRegistry.getTrustedDevice(deviceId);
    if (!trustedDevice) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REQUIRED,
        message: 'Device trust revoked',
      };
    }

    const session = this.sessionManager.createSession({
      deviceId: trustedDevice.deviceId,
      deviceName: trustedDevice.deviceName,
      remoteIp: clientMeta.remoteIp,
      sessionKey: challenge.candidateSessionKey,
      connectionRef: clientMeta.ws,
    });

    this.deviceRegistry.touchDevice(trustedDevice.deviceId);
    const serverProof = computeAuthProof(
      session.sessionKey,
      'server',
      challenge.clientNonce
    );

    recordSecurityEvent({
      level: 'info',
      type: 'SESSION_ESTABLISHED',
      message: `Authenticated session started for ${trustedDevice.deviceName}`,
      meta: { deviceId: trustedDevice.deviceId, remoteIp: clientMeta.remoteIp },
    });

    return {
      ok: true,
      session,
      serverProof,
    };
  }
}
