import crypto from 'node:crypto';
import {
  ERROR_CODES,
  PROTOCOL_VERSION,
  PairRequestPayloadSchema,
  deriveSessionKey,
  deriveSharedSecret,
  computeAuthProof,
  encodeBase64,
  randomBytes,
  validateQRPairingPayload,
} from '@pc-remote-connect/shared';
import { generatePairingCode, verifyPairingCodeConstantTime } from './PairingCode.js';
import { generatePairingQRCode } from './QRCodeService.js';
import { recordSecurityEvent } from '../utils/logger.js';

/**
 * Manages short-lived, single-use QR / code pairing workflows requiring explicit PC owner approval.
 */
export class PairingManager {
  constructor({ config, deviceRegistry, sessionManager, rateLimiter, getPort, onStateChange }) {
    this.config = config;
    this.deviceRegistry = deviceRegistry;
    this.sessionManager = sessionManager;
    this.rateLimiter = rateLimiter;
    this.getPort = getPort || (() => config.port);
    this.onStateChange = onStateChange || (() => {});
    this.activePairing = null;
    /** @type {Map<string, object>} */
    this.pendingRequests = new Map();
    /** @type {Set<string>} */
    this.usedPairingIds = new Set();
  }

  _expireIfNeeded() {
    if (this.activePairing && Date.now() > this.activePairing.expiresAtMs) {
      this.activePairing = null;
      this.onStateChange();
    }
    for (const [reqId, req] of this.pendingRequests.entries()) {
      if (Date.now() > req.expiresAtMs) {
        this.pendingRequests.delete(reqId);
        req.onDecision({
          approved: false,
          code: ERROR_CODES.PAIRING_EXPIRED,
          message: 'Pairing approval timed out.',
        });
      }
    }
  }

  async startPairing({ host, port, tls = false } = {}) {
    this._expireIfNeeded();
    const { pcDeviceId, pcPublicKey } = this.deviceRegistry.getPublicIdentity();
    const pairingId = crypto.randomUUID();
    const pairingCode = generatePairingCode(8);
    const expiresAtMs = Date.now() + this.config.pairingTtlMs;
    const expiresAt = new Date(expiresAtMs).toISOString();

    const qrPayload = {
      v: 1,
      protocolVersion: PROTOCOL_VERSION,
      pcDeviceId,
      pcName: this.config.pcName,
      host: host || this.config.displayHost,
      port: port || this.getPort() || this.config.port,
      tls: Boolean(tls),
      pairingId,
      pairingCode,
      pcPublicKey,
      expiresAt,
    };

    const validated = validateQRPairingPayload(qrPayload);
    if (!validated.success) {
      throw new Error('Failed to build valid QR pairing payload');
    }

    const qrVisuals = await generatePairingQRCode(validated.data);

    this.activePairing = {
      pairingId,
      pairingCode,
      expiresAt,
      expiresAtMs,
      consumed: false,
      qrPayload: validated.data,
      qrDataUrl: qrVisuals.dataUrl,
      qrTerminal: qrVisuals.terminalText,
      createdAt: new Date().toISOString(),
    };

    recordSecurityEvent({
      level: 'info',
      type: 'PAIRING_STARTED',
      message: 'New single-use pairing code generated',
      meta: { pairingId, expiresAt },
    });

    this.onStateChange();
    return this.getPublicState();
  }

  cancelPairing() {
    this.activePairing = null;
    for (const [reqId, req] of this.pendingRequests.entries()) {
      this.pendingRequests.delete(reqId);
      req.onDecision({
        approved: false,
        code: ERROR_CODES.PAIRING_REJECTED,
        message: 'Pairing was cancelled on the Windows PC.',
      });
    }
    recordSecurityEvent({
      level: 'info',
      type: 'PAIRING_CANCELLED',
      message: 'Active pairing cancelled by PC owner',
    });
    this.onStateChange();
  }

  submitPairingRequest(rawPayload, clientMeta, onDecision) {
    this._expireIfNeeded();

    const rate = this.rateLimiter.consume(
      `pair:${clientMeta.remoteIp}`,
      this.config.pairingRateLimitMax,
      this.config.pairingRateLimitWindowMs
    );
    if (!rate.allowed) {
      recordSecurityEvent({
        level: 'warn',
        type: 'PAIRING_RATE_LIMITED',
        message: 'Pairing rate limit exceeded',
        meta: { remoteIp: clientMeta.remoteIp },
      });
      return {
        ok: false,
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Too many pairing attempts. Wait before trying again.',
      };
    }

    const parsed = PairRequestPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Malformed pairing request payload.',
      };
    }

    const { deviceId, deviceName, clientPublicKey, clientNonce, pairingId, pairingCode } = parsed.data;

    if (pairingId && this.usedPairingIds.has(pairingId)) {
      recordSecurityEvent({
        level: 'warn',
        type: 'PAIRING_REPLAY_REJECTED',
        message: 'Rejected reuse of consumed pairing ID',
        meta: { deviceId, remoteIp: clientMeta.remoteIp },
      });
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_EXPIRED,
        message: 'Pairing code has already been used. Start a new pairing on the PC.',
      };
    }

    if (!this.activePairing) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_EXPIRED,
        message: 'No active pairing code on PC. Click Start Pairing on the PC Agent.',
      };
    }

    if (Date.now() > this.activePairing.expiresAtMs) {
      this.activePairing = null;
      this.onStateChange();
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_EXPIRED,
        message: 'Pairing code expired. Generate a new code on the PC Agent.',
      };
    }

    if (this.activePairing.consumed) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_EXPIRED,
        message: 'Pairing code was already used.',
      };
    }

    if (pairingId && pairingId !== this.activePairing.pairingId) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REJECTED,
        message: 'Pairing request does not match active PC pairing session.',
      };
    }

    if (!verifyPairingCodeConstantTime(this.activePairing.pairingCode, pairingCode)) {
      recordSecurityEvent({
        level: 'warn',
        type: 'PAIRING_INVALID_CODE',
        message: 'Rejected pairing attempt with invalid code',
        meta: { deviceId, remoteIp: clientMeta.remoteIp },
      });
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REJECTED,
        message: 'Invalid pairing code.',
      };
    }

    try {
      deriveSharedSecret(clientPublicKey, this.deviceRegistry.getSecretKey());
    } catch {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Invalid client public key format.',
      };
    }

    const requestId = crypto.randomUUID();
    const pendingEntry = {
      requestId,
      pairingId: this.activePairing.pairingId,
      deviceId,
      deviceName,
      clientPublicKey,
      clientNonce,
      remoteIp: clientMeta.remoteIp,
      connectionRef: clientMeta.ws,
      requestedAt: new Date().toISOString(),
      expiresAtMs: this.activePairing.expiresAtMs,
      onDecision,
    };

    this.pendingRequests.set(requestId, pendingEntry);
    recordSecurityEvent({
      level: 'info',
      type: 'PAIRING_PENDING_APPROVAL',
      message: `Pairing request from "${deviceName}" awaiting Windows PC approval`,
      meta: { deviceId, remoteIp: clientMeta.remoteIp, requestId },
    });
    this.onStateChange();

    return {
      ok: true,
      pending: true,
      requestId,
      pcName: this.config.pcName,
      pcDeviceId: this.deviceRegistry.getPublicIdentity().pcDeviceId,
    };
  }

  approvePendingRequest(requestId) {
    this._expireIfNeeded();
    const req = this.pendingRequests.get(requestId);
    if (!req) {
      return { ok: false, message: 'Pending pairing request not found or expired' };
    }

    this.pendingRequests.delete(requestId);

    // Enforce single-use pairing code consumption
    this.usedPairingIds.add(req.pairingId);
    if (this.activePairing && this.activePairing.pairingId === req.pairingId) {
      this.activePairing.consumed = true;
      this.activePairing = null;
    }

    // Reject any other queued pending requests tied to the same consumed pairing code
    for (const [otherId, otherReq] of this.pendingRequests.entries()) {
      if (otherReq.pairingId === req.pairingId) {
        this.pendingRequests.delete(otherId);
        otherReq.onDecision({
          approved: false,
          code: ERROR_CODES.PAIRING_REJECTED,
          message: 'Pairing code already used by another request.',
        });
      }
    }

    const trusted = this.deviceRegistry.registerTrustedDevice({
      deviceId: req.deviceId,
      deviceName: req.deviceName,
      clientPublicKey: req.clientPublicKey,
    });

    const serverNonce = encodeBase64(randomBytes(24));
    const sharedSecret = deriveSharedSecret(req.clientPublicKey, this.deviceRegistry.getSecretKey());
    const sessionKey = deriveSessionKey(sharedSecret, req.clientNonce, serverNonce, req.pairingId);
    const session = this.sessionManager.createSession({
      deviceId: trusted.deviceId,
      deviceName: trusted.deviceName,
      remoteIp: req.remoteIp,
      sessionKey,
      connectionRef: req.connectionRef,
    });

    const serverProof = computeAuthProof(sessionKey, 'server', req.clientNonce);

    recordSecurityEvent({
      level: 'info',
      type: 'PAIRING_APPROVED',
      message: `PC owner approved pairing for "${trusted.deviceName}"`,
      meta: { deviceId: trusted.deviceId, remoteIp: req.remoteIp },
    });

    req.onDecision({
      approved: true,
      pairingId: req.pairingId,
      session,
      serverNonce,
      serverProof,
      pcIdentity: {
        pcDeviceId: this.deviceRegistry.getPublicIdentity().pcDeviceId,
        pcName: this.config.pcName,
        pcPublicKey: this.deviceRegistry.getPublicIdentity().pcPublicKey,
      },
    });

    this.onStateChange();
    return { ok: true, deviceId: trusted.deviceId, sessionId: session.sessionId };
  }

  denyPendingRequest(requestId, reason = 'Pairing denied by Windows PC owner.') {
    const req = this.pendingRequests.get(requestId);
    if (!req) {
      return { ok: false, message: 'Pending pairing request not found' };
    }
    this.pendingRequests.delete(requestId);
    recordSecurityEvent({
      level: 'warn',
      type: 'PAIRING_DENIED',
      message: `PC owner denied pairing for "${req.deviceName}"`,
      meta: { deviceId: req.deviceId, remoteIp: req.remoteIp },
    });
    req.onDecision({
      approved: false,
      code: ERROR_CODES.PAIRING_REJECTED,
      message: reason,
    });
    this.onStateChange();
    return { ok: true };
  }

  getPublicState() {
    this._expireIfNeeded();
    return {
      pairingActive: Boolean(this.activePairing && !this.activePairing.consumed),
      activePairing: this.activePairing
        ? {
            pairingId: this.activePairing.pairingId,
            pairingCode: this.activePairing.pairingCode,
            expiresAt: this.activePairing.expiresAt,
            qrDataUrl: this.activePairing.qrDataUrl,
            qrTerminal: this.activePairing.qrTerminal,
            qrPayload: this.activePairing.qrPayload,
          }
        : null,
      pendingRequests: Array.from(this.pendingRequests.values()).map((r) => ({
        requestId: r.requestId,
        deviceId: r.deviceId,
        deviceName: r.deviceName,
        remoteIp: r.remoteIp,
        requestedAt: r.requestedAt,
      })),
    };
  }
}
