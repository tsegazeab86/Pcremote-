import {
  CONNECTION_STATUS,
  PROTOCOL_VERSION,
  TRANSPORT_TYPES,
  validatePCInfo,
} from '@pc-remote-connect/shared';

/**
 * Builds schema-validated PCInfo payloads from real SystemMonitor metrics and DeviceRegistry identity.
 */
export class PCInformationService {
  constructor({ config, deviceRegistry, systemMonitor }) {
    this.config = config;
    this.deviceRegistry = deviceRegistry;
    this.systemMonitor = systemMonitor;
  }

  async getPCInfo(options = {}) {
    const {
      connectionStatus = CONNECTION_STATUS.CONNECTED,
      transport = TRANSPORT_TYPES.WIFI,
      forceRefresh = false,
      lastConnectedAt = new Date().toISOString(),
    } = options;

    const metrics = await this.systemMonitor.collectMetrics(forceRefresh);
    const { pcDeviceId } = this.deviceRegistry.getPublicIdentity();

    const candidate = {
      deviceId: pcDeviceId,
      deviceName: this.config.pcName,
      operatingSystem: metrics.operatingSystem,
      operatingSystemVersion: `${metrics.operatingSystemVersion} (${metrics.architecture})`,
      agentVersion: this.config.agentVersion || null,
      protocolVersion: PROTOCOL_VERSION,
      transport,
      connectionStatus,
      cpuUsage: metrics.cpuUsage,
      memoryUsage: metrics.memoryUsage,
      diskUsage: metrics.diskUsage,
      batteryLevel: metrics.batteryLevel,
      isCharging: metrics.isCharging ?? null,
      agentStatus: options.agentStatus || 'running',
      networkStatus: metrics.networkStatus,
      uptime: metrics.uptime,
      connectionQuality: 4,
      lastConnectedAt,
    };

    const parsed = validatePCInfo(candidate);
    if (!parsed.success) {
      throw new Error('Constructed PCInfo failed shared schema validation');
    }
    return parsed.data;
  }
}
