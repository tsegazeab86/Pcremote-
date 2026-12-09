import {
  CONNECTION_STATUS,
  DEFAULT_WIFI_PORT,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  TRANSPORT_TYPES,
  computeAuthProof,
  constantTimeEqualStrings,
  createProtocolEnvelope,
  decryptSessionMessage,
  deriveSessionKey,
  deriveSharedSecret,
  encryptSessionMessage,
  isBinaryScreenFrame,
  isProtocolCompatible,
  validateFileTransferCommand,
  validatePCInfo,
  validateProtocolEnvelope,
  validateRemoteControlCommand,
  validateScreenControlCommand,
  verifyAuthProof,
} from '@pc-remote-connect/shared';
import { TRANSPORT_AVAILABILITY } from './TransportRegistry.js';
import { discoverLocalPCAgents, isAllowedLocalHost, probeAgentEndpoint } from './WiFiDiscovery.js';
import { createMobileIdentityManager } from '../security/mobileCryptoCore.js';

function mapCommandToMessageType(commandType) {
  if (commandType === MOUSE_COMMAND_TYPES.MOVE) return MESSAGE_TYPES.MOUSE_MOVE;
  if (commandType === MOUSE_COMMAND_TYPES.SCROLL) return MESSAGE_TYPES.MOUSE_SCROLL;
  if (String(commandType).startsWith('mouse.')) return MESSAGE_TYPES.MOUSE_CLICK;
  if (commandType === KEYBOARD_COMMAND_TYPES.TEXT) return MESSAGE_TYPES.KEY_TEXT;
  if (String(commandType).startsWith('keyboard.')) return MESSAGE_TYPES.KEY_PRESS;
  if (String(commandType).startsWith('media.')) return MESSAGE_TYPES.MEDIA_COMMAND;
  if (String(commandType).startsWith('clipboard.')) return MESSAGE_TYPES.CLIPBOARD_COMMAND;
  if (String(commandType).startsWith('presentation.')) return MESSAGE_TYPES.PRESENTATION_COMMAND;
  if (String(commandType).startsWith('browser.')) return MESSAGE_TYPES.BROWSER_COMMAND;
  if (String(commandType).startsWith('launcher.')) return MESSAGE_TYPES.LAUNCHER_COMMAND;
  if (String(commandType).startsWith('gamepad.')) return MESSAGE_TYPES.GAMEPAD_COMMAND;
  if (String(commandType).startsWith('power.')) return MESSAGE_TYPES.POWER_ACTION;
  return MESSAGE_TYPES.PING;
}

/**
 * Real Stage 7 LAN Wi-Fi WebSocket + NaCl E2EE transport adapter.
 */
export function createWiFiTransport(options = {}) {
  let identityManager = options.identityManager || createMobileIdentityManager();
  let getNetworkContext =
    options.getNetworkContext ||
    (async () => ({ ipAddress: '127.0.0.1', isConnected: true, type: 'WIFI' }));
  const getWebSocket = () => options.WebSocketClass || globalThis.WebSocket;
  const fetchFn = options.fetchFn || globalThis.fetch;

  let connectionStatus = CONNECTION_STATUS.DISCONNECTED;
  let activeSession = null;
  let manualDisconnect = false;
  let reconnectTimer = null;
  let lastTarget = null;

  /** @type {Set<(event: object) => void>} */
  const eventListeners = new Set();

  function emit(event) {
    for (const listener of eventListeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener error
      }
    }
  }

  function clearReconnectTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function rejectPendingRequests(session, reasonMessage = 'Connection closed') {
    if (!session?.pendingAcks) return;
    for (const [, pending] of session.pendingAcks.entries()) {
      clearTimeout(pending.timer);
      pending.resolve({
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: reasonMessage,
      });
    }
    session.pendingAcks.clear();
  }

  function cleanupActiveSocket(reason = 'disconnected') {
    if (activeSession) {
      rejectPendingRequests(activeSession, reason);
      try {
        activeSession.ws.close(1000, reason);
      } catch {
        // Ignore close errors
      }
      activeSession = null;
    }
    connectionStatus = CONNECTION_STATUS.DISCONNECTED;
  }

  function openSocket(wsUrl, timeoutMs = 8000) {
    const WS = getWebSocket();
    if (!WS) {
      return Promise.reject(new Error('WebSocket runtime not available'));
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WS(wsUrl);
      ws.binaryType = 'arraybuffer';

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {
          // Ignore
        }
        reject(new Error('CONNECTION_TIMEOUT'));
      }, timeoutMs);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ws);
      };

      ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error('CONNECTION_ERROR'));
      };

      ws.onclose = (ev) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error(ev?.reason || 'CONNECTION_CLOSED'));
      };
    });
  }

  function parseFrameEvent(rawData) {
    try {
      const text = typeof rawData === 'string' ? rawData : String(rawData);
      const parsed = JSON.parse(text);
      const checked = validateProtocolEnvelope(parsed);
      return checked.success ? checked.data : null;
    } catch {
      return null;
    }
  }

  function attachSessionHandlers(session, targetInfo) {
    const { ws } = session;

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string' && isBinaryScreenFrame(event.data)) {
        emit({
          type: 'SCREEN_FRAME_BINARY',
          rawFrame: event.data,
          sessionKey: session.sessionKey,
          receivedAtMs: Date.now(),
        });
        return;
      }

      const envelope = parseFrameEvent(event.data);
      if (!envelope) return;

      if (envelope.type === MESSAGE_TYPES.AUTH_REVOKE) {
        manualDisconnect = true;
        cleanupActiveSocket('revoked');
        emit({
          type: 'REVOKED',
          reason: envelope.payload?.reason || 'revoked',
          messageKey: 'dashboard.errors.sessionRevoked',
        });
        return;
      }

      if (envelope.type !== MESSAGE_TYPES.ENCRYPTED_ENVELOPE) {
        return;
      }

      const decrypted = decryptSessionMessage(
        session.sessionKey,
        envelope.payload,
        session.lastInboundSeq
      );
      if (!decrypted.ok) {
        return;
      }
      session.lastInboundSeq = decrypted.seq;

      const innerCheck = validateProtocolEnvelope(decrypted.data);
      if (!innerCheck.success) return;
      const inner = innerCheck.data;

      if (inner.type === MESSAGE_TYPES.COMMAND_RESULT) {
        const reqId = inner.payload?.requestId;
        const pending = reqId ? session.pendingAcks.get(reqId) : null;
        if (pending) {
          clearTimeout(pending.timer);
          session.pendingAcks.delete(reqId);
          pending.resolve({
            ok: Boolean(inner.payload?.ok),
            code: inner.payload?.code || null,
            message: inner.payload?.message || null,
            mediaInfo: inner.payload?.mediaInfo || null,
            clipboardData: inner.payload?.clipboardData || null,
            appList: inner.payload?.appList || null,
            transferData: inner.payload?.transferData || null,
          });
        }
        return;
      }

      if (inner.type === MESSAGE_TYPES.MONITOR_METRICS) {
        const parsedInfo = validatePCInfo(inner.payload);
        if (parsedInfo.success) {
          emit({
            type: 'METRICS',
            pcInfo: parsedInfo.data,
          });
        }
        return;
      }

      if (inner.type === MESSAGE_TYPES.SCREEN_CONTROL) {
        emit({
          type: 'SCREEN_CONTROL',
          data: inner.payload,
        });
        return;
      }

      if (inner.type === MESSAGE_TYPES.SCREEN_ERROR) {
        emit({
          type: 'SCREEN_ERROR',
          data: inner.payload,
        });
        return;
      }

      if (inner.type === MESSAGE_TYPES.ERROR) {
        emit({
          type: 'ERROR',
          code: inner.payload?.code || ERROR_CODES.UNKNOWN_ERROR,
          message: inner.payload?.message || 'PC Agent error',
        });
      }
    };

    ws.onclose = () => {
      if (activeSession?.ws !== ws) return;
      rejectPendingRequests(session, 'Socket disconnected');
      activeSession = null;

      if (manualDisconnect) {
        connectionStatus = CONNECTION_STATUS.DISCONNECTED;
        emit({ type: 'DISCONNECTED' });
        return;
      }

      scheduleReconnect(targetInfo);
    };

    ws.onerror = () => {
      // Close event handles cleanup & reconnect cleanly
    };
  }

  function scheduleReconnect(targetInfo, attempt = 1) {
    const maxAttempts = 3;
    if (manualDisconnect || !targetInfo || attempt > maxAttempts) {
      connectionStatus = CONNECTION_STATUS.FAILED;
      emit({
        type: 'RECONNECT_FAILED',
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.reconnectFailed',
      });
      return;
    }

    connectionStatus = CONNECTION_STATUS.RECONNECTING;
    emit({
      type: 'RECONNECTING',
      attempt,
      maxAttempts,
    });

    const delayMs = 1000 * Math.pow(2, attempt - 1);
    clearReconnectTimer();
    reconnectTimer = setTimeout(async () => {
      if (manualDisconnect) return;
      const res = await connect(targetInfo);
      if (res.ok) {
        emit({
          type: 'RECONNECTED',
          pcInfo: res.pcInfo,
        });
      } else if (res.code === ERROR_CODES.PAIRING_REQUIRED) {
        connectionStatus = CONNECTION_STATUS.FAILED;
        emit({
          type: 'RECONNECT_FAILED',
          code: res.code,
          messageKey: res.messageKey,
        });
      } else {
        scheduleReconnect(targetInfo, attempt + 1);
      }
    }, delayMs);
  }

  async function pair(pairingOptions = {}) {
    const {
      host,
      port = DEFAULT_WIFI_PORT,
      tls = false,
      pairingId,
      pairingCode,
      pcDeviceId: expectedPcDeviceId,
      pcPublicKey: expectedPcPublicKey,
      timeoutMs = 120000,
    } = pairingOptions;

    if (!isAllowedLocalHost(host)) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        messageKey: 'dashboard.errors.invalidIpAddress',
      };
    }

    if (!pairingCode || String(pairingCode).trim().length < 6) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        messageKey: 'dashboard.errors.invalidPairingCode',
      };
    }

    manualDisconnect = false;
    clearReconnectTimer();
    cleanupActiveSocket('replacing_for_pairing');

    const identity = await identityManager.getOrCreateIdentity();
    const clientNonce = identityManager.createClientNonce();
    const wsUrl = `${tls ? 'wss' : 'ws'}://${host}:${Number(port)}`;

    connectionStatus = CONNECTION_STATUS.PAIRING;
    let ws;
    try {
      ws = await openSocket(wsUrl, 8000);
    } catch {
      connectionStatus = CONNECTION_STATUS.FAILED;
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.agentUnreachable',
      };
    }

    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {
          // Ignore
        }
        connectionStatus = CONNECTION_STATUS.FAILED;
        resolve({
          ok: false,
          code: ERROR_CODES.PAIRING_EXPIRED,
          messageKey: 'dashboard.errors.pairingTimedOut',
        });
      }, timeoutMs);

      function finish(result) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!result.ok) {
          try {
            ws.close();
          } catch {
            // Ignore
          }
          connectionStatus = CONNECTION_STATUS.FAILED;
        }
        resolve(result);
      }

      ws.onclose = () => {
        finish({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.connectionClosed',
        });
      };

      ws.onmessage = async (event) => {
        const envelope = parseFrameEvent(event.data);
        if (!envelope) return;

        if (envelope.type === MESSAGE_TYPES.PAIR_PENDING) {
          emit({
            type: 'PAIR_PENDING',
            pcName: envelope.payload?.pcName,
            pcDeviceId: envelope.payload?.pcDeviceId,
          });
          return;
        }

        if (envelope.type === MESSAGE_TYPES.PAIR_REJECT || envelope.type === MESSAGE_TYPES.ERROR) {
          const code = envelope.payload?.code || ERROR_CODES.PAIRING_REJECTED;
          finish({
            ok: false,
            code,
            messageKey:
              code === ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION
                ? 'dashboard.errors.protocolIncompatible'
                : code === ERROR_CODES.PAIRING_EXPIRED
                ? 'dashboard.errors.pairingExpired'
                : code === ERROR_CODES.RATE_LIMITED
                ? 'dashboard.errors.requestInProgress'
                : 'dashboard.errors.pairingRejected',
          });
          return;
        }

        if (envelope.type === MESSAGE_TYPES.PAIR_APPROVE) {
          const {
            sessionId,
            expiresAt,
            serverNonce,
            serverProof,
            pcIdentity,
            pcInfo: rawPcInfo,
          } = envelope.payload || {};

          if (!pcIdentity?.pcDeviceId || !pcIdentity?.pcPublicKey || !serverNonce || !serverProof) {
            finish({
              ok: false,
              code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
              messageKey: 'dashboard.errors.connectionFailed',
            });
            return;
          }

          if (expectedPcDeviceId && pcIdentity.pcDeviceId !== expectedPcDeviceId) {
            finish({
              ok: false,
              code: ERROR_CODES.UNAUTHORIZED,
              messageKey: 'dashboard.errors.pcIdentityMismatch',
            });
            return;
          }

          if (
            expectedPcPublicKey &&
            !constantTimeEqualStrings(expectedPcPublicKey, pcIdentity.pcPublicKey)
          ) {
            finish({
              ok: false,
              code: ERROR_CODES.UNAUTHORIZED,
              messageKey: 'dashboard.errors.pcIdentityMismatch',
            });
            return;
          }

          try {
            const sharedSecret = deriveSharedSecret(pcIdentity.pcPublicKey, identity.secretKey);
            const sessionKey = deriveSessionKey(
              sharedSecret,
              clientNonce,
              serverNonce,
              pairingId || envelope.payload?.pairingId || pcIdentity.pcDeviceId
            );

            if (!verifyAuthProof(sessionKey, 'server', clientNonce, serverProof)) {
              finish({
                ok: false,
                code: ERROR_CODES.UNAUTHORIZED,
                messageKey: 'dashboard.errors.authVerificationFailed',
              });
              return;
            }

            await identityManager.saveTrustedPC({
              pcDeviceId: pcIdentity.pcDeviceId,
              pcName: pcIdentity.pcName,
              pcPublicKey: pcIdentity.pcPublicKey,
              host,
              port: Number(port),
              tls: Boolean(tls),
            });

            const parsedPcInfo = rawPcInfo ? validatePCInfo(rawPcInfo) : null;
            const pcInfo = parsedPcInfo?.success ? parsedPcInfo.data : null;

            const targetInfo = {
              host,
              port: Number(port),
              tls: Boolean(tls),
              pcDeviceId: pcIdentity.pcDeviceId,
            };
            lastTarget = targetInfo;

            activeSession = {
              ws,
              sessionId,
              expiresAt,
              sessionKey,
              pcDeviceId: pcIdentity.pcDeviceId,
              outboundSeq: 0,
              lastInboundSeq: 0,
              pendingAcks: new Map(),
            };
            connectionStatus = CONNECTION_STATUS.CONNECTED;
            attachSessionHandlers(activeSession, targetInfo);

            finish({
              ok: true,
              transport: TRANSPORT_TYPES.WIFI,
              pcInfo,
              pcIdentity,
            });
          } catch {
            finish({
              ok: false,
              code: ERROR_CODES.UNAUTHORIZED,
              messageKey: 'dashboard.errors.authVerificationFailed',
            });
          }
        }
      };

      const reqEnvelope = createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId: identity.deviceId,
        deviceName: identity.deviceName,
        clientPublicKey: identity.publicKey,
        clientNonce,
        ...(pairingId ? { pairingId } : {}),
        pairingCode: String(pairingCode).trim().toUpperCase(),
      });
      ws.send(JSON.stringify(reqEnvelope));
    });
  }

  async function connect(connectOptions = {}) {
    manualDisconnect = false;
    clearReconnectTimer();

    let host = connectOptions.host;
    let port = connectOptions.port ? Number(connectOptions.port) : DEFAULT_WIFI_PORT;
    let tls = Boolean(connectOptions.tls);
    let targetPcDeviceId = connectOptions.pcDeviceId || null;

    if (!host) {
      const saved = await identityManager.listTrustedPCs();
      if (saved.length === 0) {
        return {
          ok: false,
          code: ERROR_CODES.PAIRING_REQUIRED,
          messageKey: 'dashboard.errors.pairingRequired',
        };
      }
      host = saved[0].host;
      port = saved[0].port;
      tls = saved[0].tls;
      targetPcDeviceId = saved[0].pcDeviceId;
    }

    if (!isAllowedLocalHost(host)) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        messageKey: 'dashboard.errors.invalidIpAddress',
      };
    }

    if (!targetPcDeviceId) {
      const discovered = await probeAgentEndpoint({
        host,
        port,
        tls,
        timeoutMs: 2500,
        fetchFn,
      });
      if (!discovered) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.agentUnreachable',
        };
      }
      if (discovered.compatible === false) {
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION,
          messageKey:
            discovered.compatibilityReason === 'major_mismatch_upgrade_mobile'
              ? 'dashboard.errors.protocolUpgradeMobile'
              : 'dashboard.errors.protocolUpgradeAgent',
          remoteProtocolVersion: discovered.protocolVersion,
          localProtocolVersion: PROTOCOL_VERSION,
        };
      }
      targetPcDeviceId = discovered.pcDeviceId;
      tls = discovered.tlsEnabled;
    } else if (connectOptions.protocolVersion) {
      const compat = isProtocolCompatible(connectOptions.protocolVersion, PROTOCOL_VERSION);
      if (!compat.compatible) {
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION,
          messageKey:
            compat.reason === 'major_mismatch_upgrade_mobile'
              ? 'dashboard.errors.protocolUpgradeMobile'
              : 'dashboard.errors.protocolUpgradeAgent',
          remoteProtocolVersion: connectOptions.protocolVersion,
          localProtocolVersion: PROTOCOL_VERSION,
        };
      }
    }

    const trustedPC = await identityManager.getTrustedPC(targetPcDeviceId);
    if (!trustedPC) {
      return {
        ok: false,
        code: ERROR_CODES.PAIRING_REQUIRED,
        messageKey: 'dashboard.errors.pairingRequired',
        discoveredPcDeviceId: targetPcDeviceId,
      };
    }

    cleanupActiveSocket('reconnecting');

    const identity = await identityManager.getOrCreateIdentity();
    const clientNonce = identityManager.createClientNonce();
    const wsUrl = `${tls ? 'wss' : 'ws'}://${host}:${port}`;

    connectionStatus = CONNECTION_STATUS.CONNECTING;
    let ws;
    try {
      ws = await openSocket(wsUrl, 8000);
    } catch {
      connectionStatus = CONNECTION_STATUS.FAILED;
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.agentUnreachable',
      };
    }

    return new Promise((resolve) => {
      let settled = false;
      let pendingChallenge = null;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {
          // Ignore
        }
        connectionStatus = CONNECTION_STATUS.FAILED;
        resolve({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.connectionTimeout',
        });
      }, 10000);

      function finish(result) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!result.ok) {
          try {
            ws.close();
          } catch {
            // Ignore
          }
          connectionStatus = CONNECTION_STATUS.FAILED;
        }
        resolve(result);
      }

      ws.onclose = () => {
        finish({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.connectionClosed',
        });
      };

      ws.onmessage = async (event) => {
        const envelope = parseFrameEvent(event.data);
        if (!envelope) return;

        if (envelope.type === MESSAGE_TYPES.ERROR) {
          const code = envelope.payload?.code || ERROR_CODES.UNAUTHORIZED;
          if (code === ERROR_CODES.PAIRING_REQUIRED) {
            await identityManager.removeTrustedPC(trustedPC.pcDeviceId);
          }
          finish({
            ok: false,
            code,
            messageKey:
              code === ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION
                ? 'dashboard.errors.protocolIncompatible'
                : code === ERROR_CODES.PAIRING_REQUIRED
                ? 'dashboard.errors.pairingRequired'
                : code === ERROR_CODES.RATE_LIMITED
                ? 'dashboard.errors.requestInProgress'
                : 'dashboard.errors.authVerificationFailed',
          });
          return;
        }

        if (envelope.type === MESSAGE_TYPES.PAIR_CHALLENGE) {
          const { challengeId, serverNonce, pcDeviceId, pcPublicKey } = envelope.payload || {};
          if (
            pcDeviceId !== trustedPC.pcDeviceId ||
            !constantTimeEqualStrings(pcPublicKey, trustedPC.pcPublicKey)
          ) {
            finish({
              ok: false,
              code: ERROR_CODES.UNAUTHORIZED,
              messageKey: 'dashboard.errors.pcIdentityMismatch',
            });
            return;
          }

          try {
            connectionStatus = CONNECTION_STATUS.AUTHENTICATING;
            const sharedSecret = deriveSharedSecret(trustedPC.pcPublicKey, identity.secretKey);
            const sessionKey = deriveSessionKey(sharedSecret, clientNonce, serverNonce, challengeId);
            const proof = computeAuthProof(sessionKey, 'client', serverNonce);
            pendingChallenge = { challengeId, sessionKey };

            ws.send(
              JSON.stringify(
                createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
                  step: 'prove',
                  deviceId: identity.deviceId,
                  challengeId,
                  proof,
                })
              )
            );
          } catch {
            finish({
              ok: false,
              code: ERROR_CODES.UNAUTHORIZED,
              messageKey: 'dashboard.errors.authVerificationFailed',
            });
          }
          return;
        }

        if (envelope.type === MESSAGE_TYPES.SESSION_READY && pendingChallenge) {
          const { sessionId, expiresAt, serverProof, pcIdentity, pcInfo: rawPcInfo } =
            envelope.payload || {};

          if (
            !serverProof ||
            !verifyAuthProof(pendingChallenge.sessionKey, 'server', clientNonce, serverProof)
          ) {
            finish({
              ok: false,
              code: ERROR_CODES.UNAUTHORIZED,
              messageKey: 'dashboard.errors.authVerificationFailed',
            });
            return;
          }

          await identityManager.saveTrustedPC({
            ...trustedPC,
            pcName: pcIdentity?.pcName || trustedPC.pcName,
            host,
            port,
            tls,
          });

          const parsedPcInfo = rawPcInfo ? validatePCInfo(rawPcInfo) : null;
          const pcInfo = parsedPcInfo?.success ? parsedPcInfo.data : null;
          const targetInfo = { host, port, tls, pcDeviceId: trustedPC.pcDeviceId };
          lastTarget = targetInfo;

          activeSession = {
            ws,
            sessionId,
            expiresAt,
            sessionKey: pendingChallenge.sessionKey,
            pcDeviceId: trustedPC.pcDeviceId,
            outboundSeq: 0,
            lastInboundSeq: 0,
            pendingAcks: new Map(),
          };
          connectionStatus = CONNECTION_STATUS.CONNECTED;
          attachSessionHandlers(activeSession, targetInfo);

          finish({
            ok: true,
            transport: TRANSPORT_TYPES.WIFI,
            pcInfo,
            pcIdentity,
          });
        }
      };

      ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
            step: 'init',
            deviceId: identity.deviceId,
            clientNonce,
          })
        )
      );
    });
  }

  async function send(command) {
    const valid = validateRemoteControlCommand(command);
    if (!valid.success) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Invalid remote command payload',
      };
    }

    if (!activeSession || activeSession.ws.readyState !== 1) {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: 'Active authenticated Wi-Fi session required',
      };
    }

    const session = activeSession;
    const innerType = mapCommandToMessageType(valid.data.type);
    const innerEnvelope = createProtocolEnvelope(innerType, valid.data);
    session.outboundSeq += 1;
    const encrypted = encryptSessionMessage(session.sessionKey, session.outboundSeq, innerEnvelope);
    const outerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        session.pendingAcks.delete(innerEnvelope.id);
        resolve({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'PC Agent command acknowledgment timed out.',
        });
      }, 4000);

      session.pendingAcks.set(innerEnvelope.id, { resolve, timer });
      try {
        session.ws.send(JSON.stringify(outerEnvelope));
      } catch {
        clearTimeout(timer);
        session.pendingAcks.delete(innerEnvelope.id);
        resolve({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Failed to transmit WebSocket frame.',
        });
      }
    });
  }

  return {
    id: TRANSPORT_TYPES.WIFI,

    configureRuntime(runtimeDeps = {}) {
      if (runtimeDeps.identityManager) identityManager = runtimeDeps.identityManager;
      if (runtimeDeps.getNetworkContext) getNetworkContext = runtimeDeps.getNetworkContext;
    },

    getIdentityManager() {
      return identityManager;
    },

    subscribe(listener) {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },

    isAvailable() {
      return {
        available: true,
        availabilityStatus: TRANSPORT_AVAILABILITY.READY,
        reasonKey: 'dashboard.methods.wifiReadyDesc',
      };
    },

    getStatus() {
      return {
        transport: TRANSPORT_TYPES.WIFI,
        connectionStatus,
        availabilityStatus: TRANSPORT_AVAILABILITY.READY,
      };
    },

    async discover(discoverOptions = {}) {
      const net = await getNetworkContext();
      const trustedList = await identityManager.listTrustedPCs();
      const knownHosts = trustedList.map((item) => item.host);

      const scan = await discoverLocalPCAgents({
        localIpAddress: net?.ipAddress || null,
        port: discoverOptions.port || DEFAULT_WIFI_PORT,
        knownHosts,
        fetchFn,
      });

      if (!scan.ok) {
        return scan;
      }

      const trustedIds = new Set(trustedList.map((t) => t.pcDeviceId));
      const devices = scan.devices.map((d) => ({
        deviceId: d.pcDeviceId,
        deviceName: d.deviceName,
        host: d.host,
        port: d.port,
        tlsEnabled: d.tlsEnabled,
        pairingActive: d.pairingActive,
        agentVersion: d.agentVersion,
        protocolVersion: d.protocolVersion,
        compatible: d.compatible,
        compatibilityReason: d.compatibilityReason,
        negotiatedCapabilities: d.negotiatedCapabilities,
        trusted: trustedIds.has(d.pcDeviceId),
        transport: TRANSPORT_TYPES.WIFI,
        connectionStatus: CONNECTION_STATUS.DISCONNECTED,
      }));

      return {
        ok: true,
        devices,
      };
    },

    pair,
    connect,
    send,

    async sendScreenControl(command) {
      const valid = validateScreenControlCommand(command);
      if (!valid.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
          message: 'Invalid screen control command payload.',
        };
      }

      if (!activeSession || activeSession.ws.readyState !== 1) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Active authenticated Wi-Fi session required for screen preview.',
        };
      }

      const session = activeSession;
      const innerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.SCREEN_CONTROL, valid.data);
      session.outboundSeq += 1;
      const encrypted = encryptSessionMessage(
        session.sessionKey,
        session.outboundSeq,
        innerEnvelope
      );
      const outerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);

      try {
        session.ws.send(JSON.stringify(outerEnvelope));
        return { ok: true, requestId: innerEnvelope.id };
      } catch {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Failed to transmit screen control command.',
        };
      }
    },

    async sendFileCommand(command) {
      const valid = validateFileTransferCommand(command);
      if (!valid.success) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
          message: 'Invalid file transfer command payload.',
        };
      }

      if (!activeSession || activeSession.ws.readyState !== 1) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Active authenticated Wi-Fi session required for file transfer.',
        };
      }

      const session = activeSession;
      const innerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, valid.data);
      session.outboundSeq += 1;
      const encrypted = encryptSessionMessage(
        session.sessionKey,
        session.outboundSeq,
        innerEnvelope
      );
      const outerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);

      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          session.pendingAcks.delete(innerEnvelope.id);
          resolve({
            ok: false,
            code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
            message: 'File transfer step timed out.',
          });
        }, 15000);

        session.pendingAcks.set(innerEnvelope.id, { resolve, timer });
        try {
          session.ws.send(JSON.stringify(outerEnvelope));
        } catch {
          clearTimeout(timer);
          session.pendingAcks.delete(innerEnvelope.id);
          resolve({
            ok: false,
            code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
            message: 'Failed to transmit file transfer frame.',
          });
        }
      });
    },

    async requestMonitorMetrics() {
      if (!activeSession || activeSession.ws.readyState !== 1) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Active authenticated Wi-Fi session required.',
        };
      }

      const session = activeSession;
      const innerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.MONITOR_REQUEST, {});
      session.outboundSeq += 1;
      const encrypted = encryptSessionMessage(
        session.sessionKey,
        session.outboundSeq,
        innerEnvelope
      );
      const outerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);
      try {
        session.ws.send(JSON.stringify(outerEnvelope));
        return { ok: true };
      } catch {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Failed to request PC metrics.',
        };
      }
    },

    async disconnect() {
      manualDisconnect = true;
      clearReconnectTimer();
      cleanupActiveSocket('user_disconnect');
      lastTarget = null;
      return {
        ok: true,
        connectionStatus: CONNECTION_STATUS.DISCONNECTED,
      };
    },
  };
}
