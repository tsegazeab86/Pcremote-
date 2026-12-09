import crypto from 'node:crypto';
import {
  deriveSessionKey,
  deriveSharedSecret,
  encodeBase64,
  randomBytes,
} from '@pc-remote-connect/shared';

/**
 * Manages ephemeral challenge nonces and authenticated encrypted WebSocket sessions in memory.
 */
export class SessionManager {
  constructor(options = {}) {
    this.sessionTtlMs = options.sessionTtlMs ?? 4 * 60 * 60 * 1000;
    this.challengeTtlMs = options.challengeTtlMs ?? 30 * 1000;
    this.onSessionStopped = options.onSessionStopped || (() => {});
    /** @type {Map<string, object>} */
    this.sessions = new Map();
    /** @type {Map<string, object>} */
    this.challenges = new Map();
  }

  createChallenge({ deviceId, clientPublicKey, clientNonce, pcSecretKey, connectionRef }) {
    const challengeId = crypto.randomUUID();
    const serverNonce = encodeBase64(randomBytes(24));
    const sharedSecret = deriveSharedSecret(clientPublicKey, pcSecretKey);
    const candidateSessionKey = deriveSessionKey(sharedSecret, clientNonce, serverNonce, challengeId);

    const record = {
      challengeId,
      deviceId,
      clientPublicKey,
      clientNonce,
      serverNonce,
      candidateSessionKey,
      connectionRef,
      expiresAtMs: Date.now() + this.challengeTtlMs,
      used: false,
    };

    this.challenges.set(challengeId, record);
    return {
      challengeId,
      serverNonce,
      candidateSessionKey,
      expiresAt: new Date(record.expiresAtMs).toISOString(),
    };
  }

  consumeChallenge(challengeId, deviceId) {
    const record = this.challenges.get(challengeId);
    if (!record) return { ok: false, reason: 'Unknown challenge' };
    this.challenges.delete(challengeId);

    if (record.used) return { ok: false, reason: 'Challenge already used' };
    if (record.deviceId !== deviceId) return { ok: false, reason: 'Device mismatch' };
    if (Date.now() > record.expiresAtMs) return { ok: false, reason: 'Challenge expired' };

    record.used = true;
    return { ok: true, challenge: record };
  }

  createSession({
    deviceId,
    deviceName,
    remoteIp,
    sessionKey,
    connectionRef,
  }) {
    const sessionId = crypto.randomUUID();
    const now = Date.now();
    const session = {
      sessionId,
      deviceId,
      deviceName,
      remoteIp,
      sessionKey,
      connectionRef,
      createdAt: new Date(now).toISOString(),
      expiresAtMs: now + this.sessionTtlMs,
      expiresAt: new Date(now + this.sessionTtlMs).toISOString(),
      lastActivityAt: new Date(now).toISOString(),
      lastInboundSeq: 0,
      outboundSeq: 0,
      heldModifiers: new Set(),
      revoked: false,
    };
    this.sessions.set(sessionId, session);
    return session;
  }

  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (session.revoked || Date.now() > session.expiresAtMs) {
      this.revokeSession(sessionId, 'expired');
      return null;
    }
    return session;
  }

  touchSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastActivityAt = new Date().toISOString();
    }
  }

  nextOutboundSeq(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return 1;
    session.outboundSeq += 1;
    return session.outboundSeq;
  }

  revokeSession(sessionId, reason = 'revoked') {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    session.revoked = true;
    this.sessions.delete(sessionId);
    this.onSessionStopped(session, reason);
    return true;
  }

  revokeDeviceSessions(deviceId, reason = 'device_revoked') {
    let count = 0;
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.deviceId === deviceId) {
        this.revokeSession(sessionId, reason);
        count += 1;
      }
    }
    return count;
  }

  revokeAllSessions(reason = 'stopped_by_owner') {
    const ids = Array.from(this.sessions.keys());
    for (const id of ids) {
      this.revokeSession(id, reason);
    }
    return ids.length;
  }

  listActiveSessions() {
    const now = Date.now();
    const active = [];
    for (const [id, session] of this.sessions.entries()) {
      if (session.revoked || now > session.expiresAtMs) {
        this.revokeSession(id, 'expired');
        continue;
      }
      active.push({
        sessionId: session.sessionId,
        deviceId: session.deviceId,
        deviceName: session.deviceName,
        remoteIp: session.remoteIp,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        lastActivityAt: session.lastActivityAt,
      });
    }
    return active;
  }
}
