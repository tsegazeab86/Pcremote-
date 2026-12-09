import { z } from 'zod';
import { validatePCInfo } from '@pc-remote-connect/shared';

export const ManualIPSchema = z.object({
  host: z
    .string()
    .trim()
    .regex(
      /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/,
      'dashboard.errors.invalidIpAddress'
    ),
  port: z
    .string()
    .trim()
    .regex(/^\d{2,5}$/, 'dashboard.errors.invalidPort')
    .refine((val) => {
      const n = Number(val);
      return n >= 1024 && n <= 65535;
    }, 'dashboard.errors.invalidPort'),
});

/**
 * Safely parse PC telemetry supplied by an authenticated PC Agent.
 * Never invents missing metrics.
 * @param {unknown} rawData
 */
export function parseAuthenticatedPCInfo(rawData) {
  if (!rawData) return null;
  const result = validatePCInfo(rawData);
  return result.success ? result.data : null;
}

/**
 * Format uptime seconds into a readable duration string when available.
 * @param {number | null | undefined} seconds
 */
export function formatUptime(seconds) {
  if (typeof seconds !== 'number' || Number.isNaN(seconds) || seconds < 0) {
    return null;
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

/**
 * Format active connection duration mm:ss.
 * @param {string | null} connectedAtIso
 */
export function formatConnectionDuration(connectedAtIso) {
  if (!connectedAtIso) return null;
  const elapsedSec = Math.max(0, Math.floor((Date.now() - new Date(connectedAtIso).getTime()) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
