import {
  generateIdentityKeyPair,
  encodeBase64,
  randomBytes,
} from '@pc-remote-connect/shared';

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function createMemoryStorage() {
  const map = new Map();
  return {
    async getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async deleteItem(key) {
      map.delete(key);
    },
  };
}

/**
 * Pure identity and trusted-PC store core compatible with both React Native SecureStore/AsyncStorage and Node tests.
 */
export function createMobileIdentityManager(options = {}) {
  const secretStorage = options.secretStorage || createMemoryStorage();
  const publicStorage = options.publicStorage || createMemoryStorage();
  const defaultDeviceName = options.deviceName || 'Android Device';

  const IDENTITY_KEY = 'pcr_mobile_identity_v1';
  const TRUSTED_PCS_KEY = 'pcr_trusted_pcs_v1';

  let cachedIdentity = null;

  async function getOrCreateIdentity() {
    if (cachedIdentity) return cachedIdentity;

    try {
      const raw = await secretStorage.getItem(IDENTITY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.deviceId && parsed?.publicKey && parsed?.secretKey) {
          cachedIdentity = parsed;
          return cachedIdentity;
        }
      }
    } catch {
      // Regenerate cleanly if corrupted
    }

    const pair = generateIdentityKeyPair();
    const randomSuffix = bytesToHex(randomBytes(8));
    cachedIdentity = {
      deviceId: `android-${randomSuffix}`,
      deviceName: defaultDeviceName,
      publicKey: pair.publicKey,
      secretKey: pair.secretKey,
      createdAt: new Date().toISOString(),
    };

    try {
      await secretStorage.setItem(IDENTITY_KEY, JSON.stringify(cachedIdentity));
    } catch {
      // Fallback safely in memory if secure storage is unavailable (e.g. restricted web context)
    }

    return cachedIdentity;
  }

  async function listTrustedPCs() {
    try {
      const raw = await publicStorage.getItem(TRUSTED_PCS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const rawArray = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.trustedPCs)
        ? parsed.trustedPCs
        : [];
      return rawArray.filter(
        (pc) =>
          pc &&
          typeof pc.pcDeviceId === 'string' &&
          typeof pc.pcPublicKey === 'string' &&
          pc.pcDeviceId.length > 0
      );
    } catch {
      return [];
    }
  }

  async function getTrustedPC(pcDeviceId) {
    const list = await listTrustedPCs();
    return list.find((pc) => pc.pcDeviceId === pcDeviceId) || null;
  }

  async function findTrustedPCByEndpoint(host, port) {
    const list = await listTrustedPCs();
    return list.find((pc) => pc.host === host && Number(pc.port) === Number(port)) || null;
  }

  async function findTrustedPCByBleDeviceId(bleDeviceId) {
    if (!bleDeviceId) return null;
    const list = await listTrustedPCs();
    return list.find((pc) => pc.bleDeviceId === bleDeviceId) || null;
  }

  async function saveTrustedPC(record) {
    const list = await listTrustedPCs();
    const existing = list.find((item) => item.pcDeviceId === record.pcDeviceId) || null;
    const filtered = list.filter((item) => item.pcDeviceId !== record.pcDeviceId);

    const nextPort =
      record.port !== undefined && record.port !== null && !Number.isNaN(Number(record.port))
        ? Number(record.port)
        : existing?.port ?? null;

    const updated = [
      {
        pcDeviceId: record.pcDeviceId,
        pcName: record.pcName || existing?.pcName || 'Windows PC',
        pcPublicKey: record.pcPublicKey || existing?.pcPublicKey,
        host: record.host ?? existing?.host ?? null,
        port: nextPort,
        tls: record.tls !== undefined ? Boolean(record.tls) : Boolean(existing?.tls),
        bleDeviceId: record.bleDeviceId ?? existing?.bleDeviceId ?? null,
        lastTransport: record.lastTransport || existing?.lastTransport || null,
        pairedAt: record.pairedAt || existing?.pairedAt || new Date().toISOString(),
        lastConnectedAt: new Date().toISOString(),
      },
      ...filtered,
    ].slice(0, 10);

    try {
      await publicStorage.setItem(TRUSTED_PCS_KEY, JSON.stringify(updated));
    } catch {
      // Non-fatal
    }
    return updated;
  }

  async function removeTrustedPC(pcDeviceId) {
    const list = await listTrustedPCs();
    const updated = list.filter((item) => item.pcDeviceId !== pcDeviceId);
    try {
      await publicStorage.setItem(TRUSTED_PCS_KEY, JSON.stringify(updated));
    } catch {
      // Non-fatal
    }
    return updated;
  }

  function createClientNonce() {
    return encodeBase64(randomBytes(24));
  }

  return {
    getOrCreateIdentity,
    listTrustedPCs,
    getTrustedPC,
    findTrustedPCByEndpoint,
    findTrustedPCByBleDeviceId,
    saveTrustedPC,
    removeTrustedPC,
    createClientNonce,
  };
}
