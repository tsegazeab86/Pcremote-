import os from 'node:os';
import si from 'systeminformation';
import { getLocalLanInterfaces } from '../utils/NetworkUtils.js';

/**
 * Collects genuine system hardware and OS metrics without inventing missing values.
 */
export class SystemMonitor {
  constructor(options = {}) {
    this.cacheTtlMs = options.cacheTtlMs ?? 2000;
    this.lastSnapshot = null;
    this.lastCollectedAt = 0;
    this.staticOsInfo = null;
  }

  async _getStaticOsInfo() {
    if (this.staticOsInfo) return this.staticOsInfo;
    try {
      const osData = await si.osInfo();
      this.staticOsInfo = {
        operatingSystem: osData.distro || `${os.type()} ${os.release()}`,
        operatingSystemVersion: osData.release || os.release(),
        architecture: osData.arch || os.arch(),
      };
    } catch {
      this.staticOsInfo = {
        operatingSystem: `${os.type()} ${os.release()}`,
        operatingSystemVersion: os.release(),
        architecture: os.arch(),
      };
    }
    return this.staticOsInfo;
  }

  async collectMetrics(force = false) {
    const now = Date.now();
    if (!force && this.lastSnapshot && now - this.lastCollectedAt < this.cacheTtlMs) {
      return this.lastSnapshot;
    }

    const staticOs = await this._getStaticOsInfo();

    const [loadRes, memRes, fsRes, battRes] = await Promise.allSettled([
      si.currentLoad(),
      si.mem(),
      si.fsSize(),
      si.battery(),
    ]);

    let cpuUsage = null;
    if (loadRes.status === 'fulfilled' && typeof loadRes.value?.currentLoad === 'number') {
      cpuUsage = Math.max(0, Math.min(100, Number(loadRes.value.currentLoad.toFixed(1))));
    }

    let memoryUsage = null;
    if (
      memRes.status === 'fulfilled' &&
      typeof memRes.value?.total === 'number' &&
      memRes.value.total > 0
    ) {
      const used = memRes.value.active ?? memRes.value.used ?? 0;
      memoryUsage = Math.max(0, Math.min(100, Number(((used / memRes.value.total) * 100).toFixed(1))));
    }

    let diskUsage = null;
    if (fsRes.status === 'fulfilled' && Array.isArray(fsRes.value) && fsRes.value.length > 0) {
      const primaryDisk =
        fsRes.value.find((d) => d.mount === 'C:' || d.mount === '/') || fsRes.value[0];
      if (typeof primaryDisk?.use === 'number' && Number.isFinite(primaryDisk.use)) {
        diskUsage = Math.max(0, Math.min(100, Number(primaryDisk.use.toFixed(1))));
      }
    }

    let batteryLevel = null;
    let isCharging = null;
    if (
      battRes.status === 'fulfilled' &&
      battRes.value?.hasBattery &&
      typeof battRes.value?.percent === 'number'
    ) {
      batteryLevel = Math.max(0, Math.min(100, Math.round(battRes.value.percent)));
      if (typeof battRes.value?.isCharging === 'boolean') {
        isCharging = battRes.value.isCharging;
      }
    }

    const lanInterfaces = getLocalLanInterfaces();
    const networkStatus =
      lanInterfaces.length > 0 ? `LAN (${lanInterfaces[0].address})` : 'Localhost Only';

    const snapshot = {
      ...staticOs,
      cpuUsage,
      memoryUsage,
      diskUsage,
      batteryLevel,
      isCharging,
      networkStatus,
      uptime: Math.max(0, Math.floor(os.uptime())),
      collectedAt: new Date(now).toISOString(),
    };

    this.lastSnapshot = snapshot;
    this.lastCollectedAt = now;
    return snapshot;
  }
}
