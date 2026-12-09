import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { generateIdentityKeyPair } from '@pc-remote-connect/shared';

/**
 * Persists PC Agent X25519 identity and trusted Android public keys cleanly on local disk (zero plaintext passwords/tokens).
 */
export class DeviceRegistry {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.identityPath = path.join(dataDir, 'agent-identity.json');
    this.devicesPath = path.join(dataDir, 'trusted-devices.json');
    this.identity = null;
    /** @type {Map<string, object>} */
    this.devices = new Map();
    this._loadOrInit();
  }

  _ensureDir() {
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  _readJsonWithBackupFallback(filePath) {
    const candidates = [filePath, `${filePath}.bak`];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        return { parsed, recoveredFromBackup: candidate !== filePath };
      } catch {
        // Try fallback backup cleanly
      }
    }
    return { parsed: null, recoveredFromBackup: false };
  }

  _writeSecureJson(filePath, obj) {
    this._ensureDir();
    const payload = JSON.stringify(obj, null, 2);
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, payload, { mode: 0o600 });
    fs.renameSync(tmpPath, filePath);

    try {
      const bakTmpPath = `${filePath}.bak.tmp`;
      fs.writeFileSync(bakTmpPath, payload, { mode: 0o600 });
      fs.renameSync(bakTmpPath, `${filePath}.bak`);
    } catch {
      // Non-fatal backup mirror update
    }
  }

  _loadOrInit() {
    this._ensureDir();

    const idRead = this._readJsonWithBackupFallback(this.identityPath);
    if (idRead.parsed?.pcDeviceId && idRead.parsed?.publicKey && idRead.parsed?.secretKey) {
      this.identity = idRead.parsed;
      if (idRead.recoveredFromBackup) {
        this._writeSecureJson(this.identityPath, this.identity);
      }
    }

    if (!this.identity) {
      const pair = generateIdentityKeyPair();
      this.identity = {
        schemaVersion: 1,
        pcDeviceId: `pc-${crypto.randomUUID()}`,
        publicKey: pair.publicKey,
        secretKey: pair.secretKey,
        createdAt: new Date().toISOString(),
      };
      this._writeSecureJson(this.identityPath, this.identity);
    }

    const devRead = this._readJsonWithBackupFallback(this.devicesPath);
    const rawList = Array.isArray(devRead.parsed)
      ? devRead.parsed
      : Array.isArray(devRead.parsed?.devices)
      ? devRead.parsed.devices
      : null;

    if (rawList) {
      for (const item of rawList) {
        if (item?.deviceId && item?.clientPublicKey) {
          this.devices.set(item.deviceId, item);
        }
      }
      // Migrate legacy bare array or recovered backup safely to versioned envelope
      if (devRead.recoveredFromBackup || Array.isArray(devRead.parsed)) {
        this._saveDevices();
      }
    }
  }

  _saveDevices() {
    this._writeSecureJson(this.devicesPath, {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      devices: Array.from(this.devices.values()),
    });
  }

  getPublicIdentity() {
    return {
      pcDeviceId: this.identity.pcDeviceId,
      pcPublicKey: this.identity.publicKey,
    };
  }

  getSecretKey() {
    return this.identity.secretKey;
  }

  registerTrustedDevice({ deviceId, deviceName, clientPublicKey }) {
    const now = new Date().toISOString();
    const existing = this.devices.get(deviceId);
    const record = {
      deviceId,
      deviceName,
      clientPublicKey,
      pairedAt: existing?.pairedAt || now,
      lastSeenAt: now,
      revoked: false,
    };
    this.devices.set(deviceId, record);
    this._saveDevices();
    return record;
  }

  getTrustedDevice(deviceId) {
    const record = this.devices.get(deviceId);
    if (!record || record.revoked) return null;
    return record;
  }

  touchDevice(deviceId) {
    const record = this.devices.get(deviceId);
    if (!record) return;
    record.lastSeenAt = new Date().toISOString();
    this._saveDevices();
  }

  revokeDevice(deviceId) {
    const record = this.devices.get(deviceId);
    if (!record) return false;
    this.devices.delete(deviceId);
    this._saveDevices();
    return true;
  }

  listTrustedDevices() {
    return Array.from(this.devices.values())
      .filter((d) => !d.revoked)
      .map((d) => ({
        deviceId: d.deviceId,
        deviceName: d.deviceName,
        pairedAt: d.pairedAt,
        lastSeenAt: d.lastSeenAt,
      }));
  }
}
