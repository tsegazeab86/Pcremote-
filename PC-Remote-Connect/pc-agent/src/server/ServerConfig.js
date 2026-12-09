import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_HEALTH_HOST,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_WIFI_PORT,
} from '@pc-remote-connect/shared';
import { isLoopbackAddress, isPrivateLanIPv4, resolvePrimaryLanAddress } from '../utils/NetworkUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../../data');

/**
 * Create validated server configuration for the Stage 7–10 PC Agent.
 * Strictly avoids exposing services to the public internet.
 */
export function createServerConfig(overrides = {}) {
  const configuredHost = overrides.bindHost ?? overrides.host ?? process.env.PC_AGENT_HOST;
  const displayHost = resolvePrimaryLanAddress(overrides.displayHost ?? configuredHost);

  let bindHost = configuredHost || displayHost;
  if (
    bindHost !== '0.0.0.0' &&
    !isPrivateLanIPv4(bindHost) &&
    !isLoopbackAddress(bindHost)
  ) {
    throw new Error(
      `Refusing non-local bind host "${bindHost}". Configure a local LAN IPv4 or 127.0.0.1.`
    );
  }

  const port = Number(overrides.port ?? process.env.PC_AGENT_PORT ?? DEFAULT_WIFI_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid PC Agent port: ${port}`);
  }

  const adminHost = DEFAULT_HEALTH_HOST;
  const adminPort = Number(overrides.adminPort ?? process.env.PC_AGENT_ADMIN_PORT ?? port + 1);
  const dataDir = overrides.dataDir || process.env.PC_AGENT_DATA_DIR || DEFAULT_DATA_DIR;
  const transferDir =
    overrides.transferDir || process.env.PC_AGENT_TRANSFER_DIR || path.join(dataDir, 'transfers');
  const rawMaxFileBytes = Number(
    overrides.maxFileTransferBytes ?? process.env.PC_AGENT_MAX_FILE_BYTES ?? DEFAULT_MAX_FILE_BYTES
  );
  const maxFileTransferBytes =
    Number.isFinite(rawMaxFileBytes) && rawMaxFileBytes > 0
      ? Math.min(rawMaxFileBytes, DEFAULT_MAX_FILE_BYTES * 4)
      : DEFAULT_MAX_FILE_BYTES;

  return {
    agentVersion: overrides.agentVersion || '1.0.0',
    pcName: overrides.pcName || os.hostname() || 'Windows-PC',
    bindHost,
    displayHost,
    port,
    adminHost,
    adminPort,
    dataDir,
    transferDir,
    maxFileTransferBytes,
    tlsCertPath: overrides.tlsCertPath || process.env.PC_AGENT_TLS_CERT || null,
    tlsKeyPath: overrides.tlsKeyPath || process.env.PC_AGENT_TLS_KEY || null,
    maxMessageBytes: overrides.maxMessageBytes ?? 64 * 1024,
    pairingTtlMs: overrides.pairingTtlMs ?? 120 * 1000,
    sessionTtlMs: overrides.sessionTtlMs ?? 4 * 60 * 60 * 1000,
    challengeTtlMs: overrides.challengeTtlMs ?? 30 * 1000,
    authRateLimitMax: overrides.authRateLimitMax ?? 8,
    authRateLimitWindowMs: overrides.authRateLimitWindowMs ?? 60 * 1000,
    pairingRateLimitMax: overrides.pairingRateLimitMax ?? 5,
    pairingRateLimitWindowMs: overrides.pairingRateLimitWindowMs ?? 60 * 1000,
    commandRateLimitMax: overrides.commandRateLimitMax ?? 150,
    commandRateLimitWindowMs: overrides.commandRateLimitWindowMs ?? 1000,
    telemetryIntervalMs: overrides.telemetryIntervalMs ?? 3000,
    maxConnections: overrides.maxConnections ?? 10,
  };
}
