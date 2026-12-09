import express from 'express';
import {
  PROTOCOL_VERSION,
  CONNECTION_STATUS,
  DEFAULT_HEALTH_HOST,
  DEFAULT_WIFI_PORT,
  validateHealthResponse,
} from '@pc-remote-connect/shared';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('health-server');

/**
 * Create the local-only Stage 2 PC Agent health-check server.
 * Remote mouse, keyboard, screen, file, and Bluetooth controls are disabled until later stages.
 * @param {{ host?: string, port?: number, agentVersion?: string }} [options]
 */
export function createHealthServer(options = {}) {
  const host = options.host || DEFAULT_HEALTH_HOST;
  const port = options.port ?? DEFAULT_WIFI_PORT;
  const agentVersion = options.agentVersion || '1.0.0';

  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    const payload = {
      status: 'ok',
      service: 'pc-remote-connect-agent',
      protocolVersion: PROTOCOL_VERSION,
      agentVersion,
      platform: process.platform,
      controlEnabled: false,
      connectionStatus: CONNECTION_STATUS.DISCONNECTED,
      supportedTransports: [],
      timestamp: new Date().toISOString(),
    };

    const validation = validateHealthResponse(payload);
    if (!validation.success) {
      return res.status(500).json({ status: 'error', message: 'Invalid health payload' });
    }

    return res.status(200).json(validation.data);
  });

  app.use((_req, res) => {
    res.status(404).json({
      status: 'error',
      message: 'Endpoint not available. Remote control features are not enabled in Stage 2/3.',
    });
  });

  /** @type {import('node:http').Server | null} */
  let server = null;

  return {
    app,
    start() {
      return new Promise((resolve, reject) => {
        server = app.listen(port, host, () => {
          const address = server.address();
          const boundPort = typeof address === 'object' && address ? address.port : port;
          logger.info('PC Agent health server listening (localhost only, control disabled)', {
            host,
            port: boundPort,
          });
          resolve({ host, port: boundPort });
        });
        server.on('error', reject);
      });
    },
    stop() {
      return new Promise((resolve, reject) => {
        if (!server) {
          resolve();
          return;
        }
        server.close((err) => {
          server = null;
          if (err) reject(err);
          else resolve();
        });
      });
    },
  };
}
