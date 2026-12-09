import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import dgram from 'node:dgram';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  CONNECTION_STATUS,
  ERROR_CODES,
  MESSAGE_TYPES,
  MIN_SUPPORTED_PROTOCOL_VERSION,
  PROTOCOL_CAPABILITIES,
  PROTOCOL_VERSION,
  TRANSPORT_TYPES,
  createProtocolEnvelope,
  encryptSessionMessage,
  validateDiscoveryBeacon,
  validateHealthResponse,
} from '@pc-remote-connect/shared';
import { createServerConfig } from './ServerConfig.js';
import { createLogger, recordSecurityEvent, getRecentSecurityEvents } from '../utils/logger.js';
import { normalizeRemoteIp, isPrivateLanIPv4, isLoopbackAddress } from '../utils/NetworkUtils.js';
import { RateLimiter } from '../security/RateLimiter.js';
import { DeviceRegistry } from '../security/DeviceRegistry.js';
import { SessionManager } from '../security/SessionManager.js';
import { AuthenticationService } from '../security/Authentication.js';
import { PairingManager } from '../pairing/PairingManager.js';
import {
  decryptAndValidateSessionEnvelope,
  parseAndValidateRawFrame,
} from '../protocols/MessageValidator.js';
import { createWindowsInputDriver } from '../controllers/WindowsInputDriver.js';
import { MouseController } from '../controllers/MouseController.js';
import { KeyboardController } from '../controllers/KeyboardController.js';
import { MediaController } from '../controllers/MediaController.js';
import { ClipboardController } from '../controllers/ClipboardController.js';
import { PresentationController } from '../controllers/PresentationController.js';
import { BrowserController } from '../controllers/BrowserController.js';
import { AppLauncherController } from '../controllers/AppLauncherController.js';
import { GamepadController } from '../controllers/GamepadController.js';
import { PowerController } from '../controllers/PowerController.js';
import { FileTransferManager } from '../files/FileTransferManager.js';
import { SystemMonitor } from '../monitoring/SystemMonitor.js';
import { PCInformationService } from '../services/PCInformationService.js';
import { CommandDispatcher } from '../services/CommandDispatcher.js';
import { ScreenPermissions } from '../screen/ScreenPermissions.js';
import { ScreenCaptureService } from '../screen/ScreenCaptureService.js';
import { ScreenEncoder } from '../screen/ScreenEncoder.js';
import { ScreenStreamManager } from '../screen/ScreenStreamManager.js';
import { ScreenSessionManager } from '../screen/ScreenSessionManager.js';

const logger = createLogger('ws-server');
const UDP_DISCOVERY_PORT = 48721;
const UDP_DISCOVERY_MAGIC = 'PC_REMOTE_CONNECT_DISCOVER_V1';

/**
 * Create the complete Stage 7 Windows PC Agent server (HTTP/HTTPS discovery + authenticated E2EE WebSocket server).
 */
export function createPCWebSocketServer(options = {}) {
  const config = createServerConfig(options);
  const rateLimiter = options.rateLimiter || new RateLimiter();
  const deviceRegistry = options.deviceRegistry || new DeviceRegistry(config.dataDir);
  const inputDriver = options.inputDriver || createWindowsInputDriver();
  const mouseController = new MouseController(inputDriver);
  const keyboardController = new KeyboardController(inputDriver);
  const mediaController = new MediaController(inputDriver);
  const clipboardController = new ClipboardController(options.clipboardDriver);
  const presentationController = new PresentationController(inputDriver);
  const browserController = new BrowserController(inputDriver);
  const appLauncherController = new AppLauncherController({
    dataDir: config.dataDir,
    launcherDriver: options.launcherDriver,
  });
  const gamepadController = new GamepadController(inputDriver);
  const powerController = new PowerController(options.powerDriver);
  const fileTransferManager = new FileTransferManager({
    transferDir: config.transferDir,
    maxFileBytes: config.maxFileTransferBytes,
  });

  const systemMonitor = options.systemMonitor || new SystemMonitor();
  const pcInfoService = new PCInformationService({
    config,
    deviceRegistry,
    systemMonitor,
  });

  const commandDispatcher = new CommandDispatcher({
    mouseController,
    keyboardController,
    mediaController,
    clipboardController,
    presentationController,
    browserController,
    appLauncherController,
    gamepadController,
    powerController,
    rateLimiter,
    config,
  });

  /** @type {Set<import('ws').WebSocket>} */
  const openSockets = new Set();
  /** @type {WeakMap<import('ws').WebSocket, { sessionId: string | null, remoteIp: string }>} */
  const socketMeta = new WeakMap();

  const onStateSubscribers = new Set();
  function notifySubscribers() {
    for (const cb of onStateSubscribers) {
      try {
        cb();
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  const screenCaptureService = new ScreenCaptureService({
    platform: options.screenPlatform || process.platform,
    captureDriver: options.screenCaptureDriver || null,
  });
  const screenEncoder = new ScreenEncoder(options.screenEncoderOptions || {});
  const screenPermissions = new ScreenPermissions({
    deviceRegistry,
    captureService: screenCaptureService,
    platform: options.screenPlatform || process.platform,
  });
  const screenStreamManager = new ScreenStreamManager({
    captureService: screenCaptureService,
    encoder: screenEncoder,
    maxBufferedBytes: options.screenMaxBufferedBytes,
  });
  const screenSessionManager = new ScreenSessionManager({
    permissions: screenPermissions,
    captureService: screenCaptureService,
    streamManager: screenStreamManager,
    onStateChange: notifySubscribers,
  });

  const sessionManager = new SessionManager({
    sessionTtlMs: config.sessionTtlMs,
    challengeTtlMs: config.challengeTtlMs,
    onSessionStopped: (session, reason) => {
      commandDispatcher.cleanupSession(session);
      fileTransferManager.cleanupSession(session.sessionId);
      Promise.resolve(screenSessionManager.handleSessionEnded(session.sessionId, reason)).catch(
        () => {}
      );
      const ws = session.connectionRef;
      if (ws instanceof WebSocket) {
        if (ws.readyState === WebSocket.OPEN) {
          sendPlainEnvelope(ws, MESSAGE_TYPES.AUTH_REVOKE, {
            reason,
            message: 'Session ended on Windows PC.',
          });
          ws.close(4001, reason);
        }
      } else if (ws && typeof ws.terminate === 'function') {
        Promise.resolve(ws.terminate(reason)).catch(() => {});
      }
      recordSecurityEvent({
        level: 'info',
        type: 'SESSION_ENDED',
        message: `Session terminated (${reason})`,
        meta: { deviceId: session.deviceId, sessionId: session.sessionId },
      });
      notifySubscribers();
    },
  });

  const authenticationService = new AuthenticationService({
    deviceRegistry,
    sessionManager,
    rateLimiter,
    config,
  });

  const pairingManager = new PairingManager({
    config,
    deviceRegistry,
    sessionManager,
    rateLimiter,
    getPort: () => boundPort,
    onStateChange: notifySubscribers,
  });

  function sendPlainEnvelope(ws, type, payload = {}, id) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const envelope = createProtocolEnvelope(type, payload, id ? { id } : undefined);
    ws.send(JSON.stringify(envelope));
  }

  function sendEncryptedEnvelope(ws, session, type, payload = {}, id) {
    if (!ws || ws.readyState !== WebSocket.OPEN || !session || session.revoked) return;
    const inner = createProtocolEnvelope(type, payload, id ? { id } : undefined);
    const seq = sessionManager.nextOutboundSeq(session.sessionId);
    const encrypted = encryptSessionMessage(session.sessionKey, seq, inner);
    const outer = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);
    ws.send(JSON.stringify(outer));
  }

  function sendErrorEnvelope(ws, code, message, session = null) {
    if (session && !session.revoked) {
      sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.ERROR, {
        code,
        message,
        recoverable: code !== ERROR_CODES.UNAUTHORIZED && code !== ERROR_CODES.PAIRING_REQUIRED,
      });
      return;
    }
    sendPlainEnvelope(ws, MESSAGE_TYPES.ERROR, {
      code,
      message,
      recoverable: code !== ERROR_CODES.UNAUTHORIZED && code !== ERROR_CODES.PAIRING_REQUIRED,
    });
  }

  const tlsEnabled = Boolean(config.tlsCertPath && config.tlsKeyPath);

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  let httpServer = null;
  let wss = null;
  let udpSocket = null;
  let telemetryTimer = null;
  let running = false;
  let boundPort = config.port;
  let bluetoothServer = null;

  function buildDiscoveryPayload() {
    const { pcDeviceId } = deviceRegistry.getPublicIdentity();
    const pairingState = pairingManager.getPublicState();
    const payload = {
      service: 'pc-remote-connect-agent',
      protocolVersion: PROTOCOL_VERSION,
      minSupportedProtocolVersion: MIN_SUPPORTED_PROTOCOL_VERSION,
      agentVersion: config.agentVersion,
      pcDeviceId,
      deviceName: config.pcName,
      platform: process.platform,
      host: config.displayHost,
      port: boundPort,
      tlsEnabled,
      pairingActive: pairingState.pairingActive,
      availability: running ? 'ready' : 'stopped',
      capabilities: [...PROTOCOL_CAPABILITIES],
    };
    const validated = validateDiscoveryBeacon(payload);
    return validated.success ? validated.data : payload;
  }

  app.get('/health', (_req, res) => {
    const activeSessions = sessionManager.listActiveSessions();
    const payload = {
      status: 'ok',
      service: 'pc-remote-connect-agent',
      protocolVersion: PROTOCOL_VERSION,
      minSupportedProtocolVersion: MIN_SUPPORTED_PROTOCOL_VERSION,
      agentVersion: config.agentVersion,
      platform: process.platform,
      controlEnabled: inputDriver.isSupported(),
      connectionStatus:
        activeSessions.length > 0
          ? CONNECTION_STATUS.CONNECTED
          : CONNECTION_STATUS.DISCONNECTED,
      supportedTransports: bluetoothServer?.getStateSnapshot?.()?.available
        ? [TRANSPORT_TYPES.WIFI, TRANSPORT_TYPES.BLUETOOTH]
        : [TRANSPORT_TYPES.WIFI],
      capabilities: [...PROTOCOL_CAPABILITIES],
      timestamp: new Date().toISOString(),
    };
    const validation = validateHealthResponse(payload);
    if (!validation.success) {
      return res.status(500).json({ status: 'error', message: 'Invalid health payload' });
    }
    return res.status(200).json(validation.data);
  });

  app.get('/discover', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDiscoveryPayload());
  });

  app.use((_req, res) => {
    res.status(404).json({
      status: 'error',
      message: 'Endpoint not available.',
    });
  });

  async function handleAuthenticatedMessage(ws, session, innerEnvelope) {
    sessionManager.touchSession(session.sessionId);

    switch (innerEnvelope.type) {
      case MESSAGE_TYPES.PING:
        sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.PONG, {
          echoTs: innerEnvelope.payload?.ts || Date.now(),
        });
        return;

      case MESSAGE_TYPES.MONITOR_REQUEST: {
        try {
          const pcInfo = await pcInfoService.getPCInfo({
            connectionStatus: CONNECTION_STATUS.CONNECTED,
            transport: TRANSPORT_TYPES.WIFI,
            forceRefresh: true,
          });
          sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.MONITOR_METRICS, pcInfo);
        } catch (err) {
          sendErrorEnvelope(
            ws,
            ERROR_CODES.UNKNOWN_ERROR,
            err instanceof Error ? err.message : 'Unable to collect PC metrics',
            session
          );
        }
        return;
      }

      case MESSAGE_TYPES.MOUSE_MOVE:
      case MESSAGE_TYPES.MOUSE_CLICK:
      case MESSAGE_TYPES.MOUSE_SCROLL:
      case MESSAGE_TYPES.KEY_PRESS:
      case MESSAGE_TYPES.KEY_TEXT:
      case MESSAGE_TYPES.MEDIA_COMMAND:
      case MESSAGE_TYPES.CLIPBOARD_COMMAND:
      case MESSAGE_TYPES.PRESENTATION_COMMAND:
      case MESSAGE_TYPES.BROWSER_COMMAND:
      case MESSAGE_TYPES.LAUNCHER_COMMAND:
      case MESSAGE_TYPES.GAMEPAD_COMMAND:
      case MESSAGE_TYPES.POWER_ACTION: {
        const result = commandDispatcher.dispatch(innerEnvelope.payload, session);
        sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.COMMAND_RESULT, {
          requestId: innerEnvelope.id,
          commandType: innerEnvelope.payload?.type || null,
          ok: Boolean(result.ok),
          code: result.ok ? null : result.code || ERROR_CODES.UNKNOWN_ERROR,
          message: result.message || null,
          ...(result.mediaInfo ? { mediaInfo: result.mediaInfo } : {}),
          ...(result.clipboardData ? { clipboardData: result.clipboardData } : {}),
          ...(result.appList ? { appList: result.appList } : {}),
        });
        return;
      }

      case MESSAGE_TYPES.FILE_TRANSFER_COMMAND:
      case MESSAGE_TYPES.FILE_TRANSFER_INIT: {
        const result = fileTransferManager.handleCommand(innerEnvelope.payload, session);
        sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.COMMAND_RESULT, {
          requestId: innerEnvelope.id,
          commandType: innerEnvelope.payload?.type || null,
          ok: Boolean(result.ok),
          code: result.ok ? null : result.code || ERROR_CODES.UNKNOWN_ERROR,
          message: result.message || null,
          ...(result.transferData ? { transferData: result.transferData } : {}),
        });
        notifySubscribers();
        return;
      }

      case MESSAGE_TYPES.SCREEN_CONTROL: {
        await screenSessionManager.handleControlCommand({
          command: innerEnvelope.payload,
          session,
          sendEncrypted: async (actionType, payload) => {
            sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.SCREEN_CONTROL, {
              type: actionType,
              payload,
            });
          },
          sendScreenError: async (code, message, recoverable = true) => {
            sendEncryptedEnvelope(ws, session, MESSAGE_TYPES.SCREEN_ERROR, {
              code,
              message,
              recoverable,
            });
          },
        });
        return;
      }

      default:
        recordSecurityEvent({
          level: 'warn',
          type: 'DISALLOWED_INNER_MESSAGE',
          message: 'Rejected disallowed inner message type',
          meta: { type: innerEnvelope.type, deviceId: session.deviceId },
        });
        sendErrorEnvelope(
          ws,
          ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          `Message type not permitted: ${innerEnvelope.type}`,
          session
        );
    }
  }

  async function handleSocketMessage(ws, rawData) {
    const meta = socketMeta.get(ws);
    if (!meta) return;

    const frame = parseAndValidateRawFrame(rawData, config.maxMessageBytes);
    if (!frame.ok) {
      recordSecurityEvent({
        level: 'warn',
        type: 'INVALID_FRAME',
        message: frame.message,
        meta: { remoteIp: meta.remoteIp },
      });
      const currentSession = meta.sessionId ? sessionManager.getSession(meta.sessionId) : null;
      sendErrorEnvelope(ws, frame.code, frame.message, currentSession);
      return;
    }

    const envelope = frame.envelope;
    const activeSession = meta.sessionId ? sessionManager.getSession(meta.sessionId) : null;

    if (meta.sessionId && !activeSession) {
      meta.sessionId = null;
      sendErrorEnvelope(ws, ERROR_CODES.SESSION_EXPIRED, 'Session expired. Re-authenticate.');
      ws.close(4002, 'session_expired');
      return;
    }

    // Once authenticated, ONLY encrypted envelopes are accepted (prevents plaintext command injection).
    if (activeSession) {
      if (envelope.type !== MESSAGE_TYPES.ENCRYPTED_ENVELOPE) {
        recordSecurityEvent({
          level: 'warn',
          type: 'UNENCRYPTED_COMMAND_REJECTED',
          message: 'Rejected unencrypted frame on authenticated session',
          meta: { deviceId: activeSession.deviceId, type: envelope.type },
        });
        sendErrorEnvelope(
          ws,
          ERROR_CODES.UNAUTHORIZED,
          'Active sessions require encrypted envelopes.',
          activeSession
        );
        return;
      }

      const decrypted = decryptAndValidateSessionEnvelope(activeSession, envelope.payload);
      if (!decrypted.ok) {
        recordSecurityEvent({
          level: 'warn',
          type: 'AEAD_DECRYPT_FAILED',
          message: decrypted.message,
          meta: { deviceId: activeSession.deviceId },
        });
        sendErrorEnvelope(ws, decrypted.code, decrypted.message, activeSession);
        return;
      }

      await handleAuthenticatedMessage(ws, activeSession, decrypted.envelope);
      return;
    }

    // Pre-authentication handlers: ONLY PING, PAIR_REQUEST, and AUTH_SESSION are allowed!
    if (envelope.type === MESSAGE_TYPES.PING) {
      sendPlainEnvelope(ws, MESSAGE_TYPES.PONG, { ts: Date.now() });
      return;
    }

    if (envelope.type === MESSAGE_TYPES.PAIR_REQUEST) {
      const submission = pairingManager.submitPairingRequest(
        envelope.payload,
        { remoteIp: meta.remoteIp, ws },
        async (decision) => {
          if (!decision.approved) {
            sendPlainEnvelope(ws, MESSAGE_TYPES.PAIR_REJECT, {
              code: decision.code || ERROR_CODES.PAIRING_REJECTED,
              message: decision.message || 'Pairing rejected.',
            });
            return;
          }

          decision.session.transport = TRANSPORT_TYPES.WIFI;
          meta.sessionId = decision.session.sessionId;
          let pcInfo = null;
          try {
            pcInfo = await pcInfoService.getPCInfo({
              connectionStatus: CONNECTION_STATUS.CONNECTED,
              transport: TRANSPORT_TYPES.WIFI,
              forceRefresh: true,
            });
          } catch {
            pcInfo = null;
          }

          sendPlainEnvelope(ws, MESSAGE_TYPES.PAIR_APPROVE, {
            pairingId: decision.pairingId,
            sessionId: decision.session.sessionId,
            expiresAt: decision.session.expiresAt,
            serverNonce: decision.serverNonce,
            serverProof: decision.serverProof,
            pcIdentity: decision.pcIdentity,
            pcInfo,
          });
          notifySubscribers();
        }
      );

      if (!submission.ok) {
        sendPlainEnvelope(ws, MESSAGE_TYPES.PAIR_REJECT, {
          code: submission.code,
          message: submission.message,
        });
        return;
      }

      sendPlainEnvelope(ws, MESSAGE_TYPES.PAIR_PENDING, {
        requestId: submission.requestId,
        pcName: submission.pcName,
        pcDeviceId: submission.pcDeviceId,
        message: 'Awaiting approval on Windows PC.',
      });
      return;
    }

    if (envelope.type === MESSAGE_TYPES.AUTH_SESSION) {
      const step = envelope.payload?.step;
      if (step === 'init') {
        const initRes = authenticationService.beginSessionHandshake(envelope.payload, {
          remoteIp: meta.remoteIp,
          ws,
        });
        if (!initRes.ok) {
          sendErrorEnvelope(ws, initRes.code, initRes.message);
          return;
        }
        sendPlainEnvelope(ws, MESSAGE_TYPES.PAIR_CHALLENGE, {
          challengeId: initRes.challengeId,
          serverNonce: initRes.serverNonce,
          expiresAt: initRes.expiresAt,
          pcDeviceId: initRes.pcDeviceId,
          pcPublicKey: initRes.pcPublicKey,
        });
        return;
      }

      if (step === 'prove') {
        const proveRes = authenticationService.completeSessionHandshake(envelope.payload, {
          remoteIp: meta.remoteIp,
          ws,
        });
        if (!proveRes.ok) {
          sendErrorEnvelope(ws, proveRes.code, proveRes.message);
          return;
        }

        proveRes.session.transport = TRANSPORT_TYPES.WIFI;
        meta.sessionId = proveRes.session.sessionId;
        let pcInfo = null;
        try {
          pcInfo = await pcInfoService.getPCInfo({
            connectionStatus: CONNECTION_STATUS.CONNECTED,
            transport: TRANSPORT_TYPES.WIFI,
            forceRefresh: true,
          });
        } catch {
          pcInfo = null;
        }

        sendPlainEnvelope(ws, MESSAGE_TYPES.SESSION_READY, {
          sessionId: proveRes.session.sessionId,
          expiresAt: proveRes.session.expiresAt,
          serverProof: proveRes.serverProof,
          pcIdentity: {
            pcDeviceId: deviceRegistry.getPublicIdentity().pcDeviceId,
            pcName: config.pcName,
            pcPublicKey: deviceRegistry.getPublicIdentity().pcPublicKey,
          },
          pcInfo,
        });
        notifySubscribers();
        return;
      }

      sendErrorEnvelope(ws, ERROR_CODES.INVALID_MESSAGE_FORMAT, 'Invalid AUTH_SESSION step.');
      return;
    }

    // Any command or monitor request prior to authentication is strictly rejected!
    recordSecurityEvent({
      level: 'warn',
      type: 'UNAUTHORIZED_PREAUTH_COMMAND',
      message: `Blocked unauthenticated message type: ${envelope.type}`,
      meta: { remoteIp: meta.remoteIp },
    });
    sendErrorEnvelope(
      ws,
      ERROR_CODES.UNAUTHORIZED,
      'Authentication required before sending commands.'
    );
  }

  function startUdpResponder() {
    if (options.enableUdpDiscovery === false) return;
    try {
      udpSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      udpSocket.on('error', () => {
        // Non-fatal if UDP port is already bound or restricted in sandbox
        try {
          udpSocket?.close();
        } catch {
          // Ignore close error
        }
        udpSocket = null;
      });
      udpSocket.on('message', (msg, rinfo) => {
        const payloadText = msg.toString('utf8').trim();
        if (payloadText !== UDP_DISCOVERY_MAGIC) return;
        const senderIp = normalizeRemoteIp(rinfo.address);
        if (!isPrivateLanIPv4(senderIp) && !isLoopbackAddress(senderIp)) return;
        const beacon = JSON.stringify(buildDiscoveryPayload());
        udpSocket.send(beacon, rinfo.port, rinfo.address);
      });
      udpSocket.bind(options.udpDiscoveryPort ?? UDP_DISCOVERY_PORT);
    } catch {
      udpSocket = null;
    }
  }

  async function start() {
    if (running) {
      return { host: config.bindHost, displayHost: config.displayHost, port: boundPort, tlsEnabled };
    }

    if (tlsEnabled) {
      const cert = fs.readFileSync(config.tlsCertPath);
      const key = fs.readFileSync(config.tlsKeyPath);
      httpServer = https.createServer({ cert, key }, app);
    } else {
      httpServer = http.createServer(app);
    }

    wss = new WebSocketServer({
      server: httpServer,
      maxPayload: config.maxMessageBytes,
    });

    wss.on('connection', (ws, req) => {
      const remoteIp = normalizeRemoteIp(req.socket.remoteAddress);

      if (openSockets.size >= config.maxConnections) {
        recordSecurityEvent({
          level: 'warn',
          type: 'MAX_CONNECTIONS_REACHED',
          message: 'Rejected WebSocket connection: server connection limit reached',
          meta: { remoteIp },
        });
        ws.close(1013, 'Server busy');
        return;
      }

      const connRate = rateLimiter.consume(
        `ws-conn:${remoteIp}`,
        20,
        60 * 1000
      );
      if (!connRate.allowed) {
        ws.close(1008, 'Rate limit exceeded');
        return;
      }

      openSockets.add(ws);
      socketMeta.set(ws, { sessionId: null, remoteIp });

      ws.on('message', (data) => {
        handleSocketMessage(ws, data).catch((err) => {
          logger.error('Error handling WebSocket frame', {
            message: err instanceof Error ? err.message : String(err),
          });
        });
      });

      ws.on('close', () => {
        openSockets.delete(ws);
        const meta = socketMeta.get(ws);
        if (meta?.sessionId) {
          sessionManager.revokeSession(meta.sessionId, 'socket_closed');
        }
        notifySubscribers();
      });

      ws.on('error', () => {
        openSockets.delete(ws);
      });
    });

    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(config.port, config.bindHost, () => {
        const addr = httpServer.address();
        boundPort = typeof addr === 'object' && addr ? addr.port : config.port;
        running = true;
        resolve();
      });
    });

    telemetryTimer = setInterval(async () => {
      const sessions = sessionManager.listActiveSessions();
      if (sessions.length === 0) return;
      try {
        const pcInfo = await pcInfoService.getPCInfo({
          connectionStatus: CONNECTION_STATUS.CONNECTED,
          transport: TRANSPORT_TYPES.WIFI,
        });
        for (const sInfo of sessions) {
          const fullSession = sessionManager.getSession(sInfo.sessionId);
          if (fullSession?.connectionRef) {
            sendEncryptedEnvelope(
              fullSession.connectionRef,
              fullSession,
              MESSAGE_TYPES.MONITOR_METRICS,
              pcInfo
            );
            if (screenSessionManager.activeSessionId === sInfo.sessionId) {
              sendEncryptedEnvelope(
                fullSession.connectionRef,
                fullSession,
                MESSAGE_TYPES.SCREEN_CONTROL,
                {
                  type: 'screen.status',
                  payload: screenSessionManager.getStatusSnapshot(),
                }
              );
            }
          }
        }
      } catch {
        // Skip failed telemetry tick cleanly
      }
    }, config.telemetryIntervalMs);

    startUdpResponder();

    recordSecurityEvent({
      level: 'info',
      type: 'AGENT_STARTED',
      message: `PC Agent listening on ${config.displayHost}:${boundPort} (${tlsEnabled ? 'wss' : 'ws + NaCl E2EE'})`,
    });
    logger.info('PC Agent WebSocket server started', {
      bindHost: config.bindHost,
      displayHost: config.displayHost,
      port: boundPort,
      tlsEnabled,
      windowsInputSupported: inputDriver.isSupported(),
    });
    notifySubscribers();

    return { host: config.bindHost, displayHost: config.displayHost, port: boundPort, tlsEnabled };
  }

  function stopAllConnections(reason = 'stopped_by_owner') {
    pairingManager.cancelPairing();
    Promise.resolve(screenSessionManager.stopStream(reason)).catch(() => {});
    const count = sessionManager.revokeAllSessions(reason);
    for (const ws of openSockets) {
      try {
        ws.close(4001, reason);
      } catch {
        // Ignore close error
      }
    }
    openSockets.clear();
    if (bluetoothServer && typeof bluetoothServer.stopAllConnections === 'function') {
      Promise.resolve(bluetoothServer.stopAllConnections(reason)).catch(() => {});
    }
    recordSecurityEvent({
      level: 'warn',
      type: 'STOP_ALL_CONNECTIONS',
      message: `PC owner stopped all remote connections (${count} active session(s))`,
    });
    notifySubscribers();
    return count;
  }

  async function stop() {
    if (!running && !httpServer) return;
    running = false;

    if (telemetryTimer) {
      clearInterval(telemetryTimer);
      telemetryTimer = null;
    }

    await screenSessionManager.stopStream('agent_shutdown');
    stopAllConnections('server_shutdown');

    if (udpSocket) {
      try {
        udpSocket.close();
      } catch {
        // Ignore
      }
      udpSocket = null;
    }

    if (wss) {
      await new Promise((resolve) => wss.close(() => resolve()));
      wss = null;
    }

    if (httpServer) {
      httpServer.closeIdleConnections?.();
      await new Promise((resolve) => httpServer.close(() => resolve()));
      httpServer = null;
    }

    recordSecurityEvent({
      level: 'info',
      type: 'AGENT_STOPPED',
      message: 'PC Agent WebSocket server stopped',
    });
    notifySubscribers();
  }

  function getStateSnapshot() {
    const pairingState = pairingManager.getPublicState();
    return {
      running,
      versionInfo: {
        agentVersion: config.agentVersion,
        protocolVersion: PROTOCOL_VERSION,
        minSupportedProtocolVersion: MIN_SUPPORTED_PROTOCOL_VERSION,
        capabilities: [...PROTOCOL_CAPABILITIES],
      },
      pcName: config.pcName,
      pcDeviceId: deviceRegistry.getPublicIdentity().pcDeviceId,
      bindHost: config.bindHost,
      displayHost: config.displayHost,
      port: boundPort,
      tlsEnabled,
      windowsInputSupported: inputDriver.isSupported(),
      pairing: pairingState,
      trustedDevices: deviceRegistry.listTrustedDevices(),
      activeSessions: sessionManager.listActiveSessions(),
      bluetooth: bluetoothServer ? bluetoothServer.getStateSnapshot() : null,
      screen: screenSessionManager.getAdminSummary(),
      transfers: fileTransferManager.getSummary(),
      securityEvents: getRecentSecurityEvents(25),
    };
  }

  function stopScreenSharingByOwner(reason = 'stopped_by_owner') {
    const activeSid = screenSessionManager.activeSessionId;
    const activeSess = activeSid ? sessionManager.getSession(activeSid) : null;
    return screenSessionManager.stopStream(reason, {
      notifyClient: async (statusPayload) => {
        if (activeSess?.connectionRef instanceof WebSocket) {
          sendEncryptedEnvelope(activeSess.connectionRef, activeSess, MESSAGE_TYPES.SCREEN_CONTROL, {
            type: 'screen.status',
            payload: statusPayload,
          });
        }
      },
    });
  }

  return {
    config,
    deviceRegistry,
    sessionManager,
    pairingManager,
    authenticationService,
    pcInfoService,
    commandDispatcher,
    clipboardController,
    appLauncherController,
    powerController,
    fileTransferManager,
    rateLimiter,
    inputDriver,
    screenCaptureService,
    screenSessionManager,
    stopScreenSharingByOwner,
    attachBluetoothServer(btServer) {
      bluetoothServer = btServer;
    },
    start,
    stop,
    stopAllConnections,
    getStateSnapshot,
    subscribe(listener) {
      onStateSubscribers.add(listener);
      return () => onStateSubscribers.delete(listener);
    },
  };
}
