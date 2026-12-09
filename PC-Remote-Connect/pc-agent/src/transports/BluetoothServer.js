import {
  BLE_ADAPTER_STATES,
  BLE_COMMAND_CHAR_UUID,
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_RESPONSE_CHAR_UUID,
  BLE_SERVICE_UUID,
  BLE_STATUS_CHAR_UUID,
  CONNECTION_STATUS,
  ERROR_CODES,
  MESSAGE_TYPES,
  TRANSPORT_TYPES,
  buildBleStatusPayload,
  validateBlePublicStatus,
} from '@pc-remote-connect/shared';
import { createLogger, recordSecurityEvent } from '../utils/logger.js';
import {
  decryptAndValidateSessionEnvelope,
  parseAndValidateRawFrame,
} from '../protocols/MessageValidator.js';
import { createBluetoothAdapter } from './BluetoothAdapter.js';
import { createBluetoothPairingHandler } from './BluetoothPairing.js';
import { BluetoothPeerSession } from './BluetoothSession.js';

const logger = createLogger('ble-server');

/**
 * Windows PC Agent BLE GATT Server exposing versioned Control, Response, and Status characteristics.
 * Reuses DeviceRegistry, PairingManager, SessionManager, AuthenticationService, CommandDispatcher,
 * and PCInformationService from Stage 7 so all authorization and security invariants are identical.
 */
export function createPCBluetoothServer({
  agentServer,
  adapterOptions = {},
} = {}) {
  const {
    config,
    deviceRegistry,
    sessionManager,
    pairingManager,
    authenticationService,
    pcInfoService,
    commandDispatcher,
    rateLimiter,
  } = agentServer;

  const adapter = createBluetoothAdapter(adapterOptions);
  /** @type {Map<string | number, BluetoothPeerSession>} */
  const peerSessions = new Map();
  let running = false;
  let advertising = false;
  let statusUpdateCallback = null;
  let telemetryTimer = null;

  const onStateSubscribers = new Set();
  function notifySubscribers() {
    pushPublicStatusNotify();
    for (const cb of onStateSubscribers) {
      try {
        cb();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  const pairingHandler = createBluetoothPairingHandler({
    pairingManager,
    pcInfoService,
    notifySubscribers,
  });

  function buildStatusBuffer() {
    const { pcDeviceId } = deviceRegistry.getPublicIdentity();
    const pairingState = pairingManager.getPublicState();
    const payload = buildBleStatusPayload({
      pcDeviceId,
      pcName: config.pcName,
      availability: running ? 'ready' : 'stopped',
      pairingActive: pairingState.pairingActive,
    });
    const validated = validateBlePublicStatus(payload);
    return Buffer.from(JSON.stringify(validated.success ? validated.data : payload), 'utf8');
  }

  function pushPublicStatusNotify() {
    if (typeof statusUpdateCallback === 'function') {
      try {
        statusUpdateCallback(buildStatusBuffer());
      } catch {
        // Ignore notify error
      }
    }
  }

  function getOrCreatePeerSession(handle, peerAddress) {
    const key = String(handle ?? 'default');
    let peer = peerSessions.get(key);
    if (!peer || peer.closed) {
      peer = new BluetoothPeerSession({
        handle: key,
        peerAddress: peerAddress || `ble:${key}`,
        sessionManager,
        commandDispatcher,
        onRevokedClose: (closedHandle) => {
          peerSessions.delete(String(closedHandle));
          const bleno = adapter.getBleno();
          if (bleno && typeof bleno.disconnect === 'function') {
            try {
              bleno.disconnect(closedHandle);
            } catch {
              // Ignore native disconnect error
            }
          }
          notifySubscribers();
        },
      });
      peerSessions.set(key, peer);
    }
    return peer;
  }

  async function handleAuthenticatedEnvelope(peer, session, innerEnvelope) {
    sessionManager.touchSession(session.sessionId);

    switch (innerEnvelope.type) {
      case MESSAGE_TYPES.PING:
        await peer.sendEncryptedEnvelope(session, MESSAGE_TYPES.PONG, {
          echoTs: innerEnvelope.payload?.ts || Date.now(),
        });
        return;

      case MESSAGE_TYPES.MONITOR_REQUEST: {
        try {
          const pcInfo = await pcInfoService.getPCInfo({
            connectionStatus: CONNECTION_STATUS.CONNECTED,
            transport: TRANSPORT_TYPES.BLUETOOTH,
            forceRefresh: true,
          });
          await peer.sendEncryptedEnvelope(session, MESSAGE_TYPES.MONITOR_METRICS, pcInfo);
        } catch (err) {
          await peer.sendError(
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
        await peer.sendEncryptedEnvelope(session, MESSAGE_TYPES.COMMAND_RESULT, {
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
      case MESSAGE_TYPES.FILE_TRANSFER_INIT:
        await peer.sendEncryptedEnvelope(session, MESSAGE_TYPES.COMMAND_RESULT, {
          requestId: innerEnvelope.id,
          commandType: innerEnvelope.payload?.type || null,
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'File transfers require a local Wi-Fi connection. Bluetooth is reserved for lightweight control commands.',
        });
        return;

      case MESSAGE_TYPES.SCREEN_CONTROL:
        await peer.sendError(
          ERROR_CODES.SCREEN_WIFI_REQUIRED,
          'Live screen preview requires a Wi-Fi connection. Bluetooth is reserved for low-bandwidth commands.',
          session
        );
        return;

      default:
        recordSecurityEvent({
          level: 'warn',
          type: 'DISALLOWED_BLE_INNER_MESSAGE',
          message: 'Rejected disallowed inner BLE message type',
          meta: { type: innerEnvelope.type, deviceId: session.deviceId },
        });
        await peer.sendError(
          ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          `Message type not permitted: ${innerEnvelope.type}`,
          session
        );
    }
  }

  async function handleCompleteReassembledMessage(peer, textPayload) {
    const frame = parseAndValidateRawFrame(textPayload, config.maxMessageBytes);
    if (!frame.ok) {
      recordSecurityEvent({
        level: 'warn',
        type: 'INVALID_BLE_FRAME',
        message: frame.message,
        meta: { peerAddress: peer.peerAddress },
      });
      await peer.sendError(frame.code, frame.message, peer.getActiveSession());
      return;
    }

    const envelope = frame.envelope;
    const activeSession = peer.getActiveSession();

    if (peer.sessionId && !activeSession) {
      peer.sessionId = null;
      await peer.sendError(ERROR_CODES.SESSION_EXPIRED, 'Bluetooth session expired. Re-authenticate.');
      await peer.terminate('session_expired');
      return;
    }

    // Authenticated BLE peers MUST wrap all control/monitor frames inside ENCRYPTED_ENVELOPE
    if (activeSession) {
      if (envelope.type !== MESSAGE_TYPES.ENCRYPTED_ENVELOPE) {
        recordSecurityEvent({
          level: 'warn',
          type: 'UNENCRYPTED_BLE_COMMAND_REJECTED',
          message: 'Rejected unencrypted BLE frame on authenticated session',
          meta: { deviceId: activeSession.deviceId, type: envelope.type },
        });
        await peer.sendError(
          ERROR_CODES.UNAUTHORIZED,
          'Active Bluetooth sessions require encrypted envelopes.',
          activeSession
        );
        return;
      }

      const decrypted = decryptAndValidateSessionEnvelope(activeSession, envelope.payload);
      if (!decrypted.ok) {
        recordSecurityEvent({
          level: 'warn',
          type: 'BLE_AEAD_DECRYPT_FAILED',
          message: decrypted.message,
          meta: { deviceId: activeSession.deviceId },
        });
        await peer.sendError(decrypted.code, decrypted.message, activeSession);
        return;
      }

      await handleAuthenticatedEnvelope(peer, activeSession, decrypted.envelope);
      return;
    }

    // Pre-authentication BLE handlers: ONLY PING, PAIR_REQUEST, AUTH_SESSION
    if (envelope.type === MESSAGE_TYPES.PING) {
      await peer.sendEnvelope(MESSAGE_TYPES.PONG, { ts: Date.now(), transport: TRANSPORT_TYPES.BLUETOOTH });
      return;
    }

    if (envelope.type === MESSAGE_TYPES.PAIR_REQUEST) {
      await pairingHandler.handlePairRequest(peer, envelope);
      return;
    }

    if (envelope.type === MESSAGE_TYPES.AUTH_SESSION) {
      const step = envelope.payload?.step;
      if (step === 'init') {
        const initRes = authenticationService.beginSessionHandshake(envelope.payload, {
          remoteIp: peer.peerAddress,
          ws: peer,
        });
        if (!initRes.ok) {
          await peer.sendError(initRes.code, initRes.message);
          return;
        }
        await peer.sendEnvelope(MESSAGE_TYPES.PAIR_CHALLENGE, {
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
          remoteIp: peer.peerAddress,
          ws: peer,
        });
        if (!proveRes.ok) {
          await peer.sendError(proveRes.code, proveRes.message);
          return;
        }

        peer.bindAuthenticatedSession(proveRes.session);
        let pcInfo = null;
        try {
          pcInfo = await pcInfoService.getPCInfo({
            connectionStatus: CONNECTION_STATUS.CONNECTED,
            transport: TRANSPORT_TYPES.BLUETOOTH,
            forceRefresh: true,
          });
        } catch {
          pcInfo = null;
        }

        await peer.sendEnvelope(MESSAGE_TYPES.SESSION_READY, {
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

      await peer.sendError(ERROR_CODES.INVALID_MESSAGE_FORMAT, 'Invalid AUTH_SESSION step.');
      return;
    }

    recordSecurityEvent({
      level: 'warn',
      type: 'UNAUTHORIZED_PREAUTH_BLE_COMMAND',
      message: `Blocked unauthenticated BLE message type: ${envelope.type}`,
      meta: { peerAddress: peer.peerAddress },
    });
    await peer.sendError(
      ERROR_CODES.UNAUTHORIZED,
      'Bluetooth authentication required before sending commands.'
    );
  }

  function buildGattServices(bleno) {
    const Characteristic = bleno.Characteristic;
    const PrimaryService = bleno.PrimaryService;

    const commandChar = new Characteristic({
      uuid: BLE_COMMAND_CHAR_UUID,
      properties: ['write', 'writeWithoutResponse'],
      onWriteRequest(handleOrData, maybeDataOrOffset, maybeOffsetOrWithoutResp, maybeWithoutRespOrCb, maybeCb) {
        // Support both @stoprocent/bleno (handle, data, offset, withoutResponse, cb)
        // and legacy bleno signatures cleanly
        let handle = 'default';
        let data;
        let offset;
        let callback;

        if (typeof maybeCb === 'function') {
          handle = handleOrData ?? 'default';
          data = maybeDataOrOffset;
          offset = maybeOffsetOrWithoutResp;
          callback = maybeCb;
        } else {
          data = handleOrData;
          offset = maybeDataOrOffset;
          callback = maybeWithoutRespOrCb;
        }

        if (offset && offset > 0) {
          callback(Characteristic.RESULT_ATTR_NOT_LONG);
          return;
        }

        const peer = getOrCreatePeerSession(handle);
        const rate = rateLimiter.consume(`ble-rx:${peer.peerAddress}`, 320, 1000);
        if (!rate.allowed) {
          callback(Characteristic.RESULT_UNLIKELY_ERROR);
          return;
        }

        const reassembled = peer.pushIncomingChunk(new Uint8Array(data));
        if (reassembled.status === 'error') {
          peer.sendError(ERROR_CODES.INVALID_MESSAGE_FORMAT, reassembled.message, peer.getActiveSession());
          callback(Characteristic.RESULT_SUCCESS);
          return;
        }

        if (reassembled.status === 'complete') {
          handleCompleteReassembledMessage(peer, reassembled.text).catch((err) => {
            logger.error('Error processing BLE message', {
              message: err instanceof Error ? err.message : String(err),
            });
          });
        }

        callback(Characteristic.RESULT_SUCCESS);
      },
    });

    const responseChar = new Characteristic({
      uuid: BLE_RESPONSE_CHAR_UUID,
      properties: ['notify'],
      onSubscribe(handleOrMaxSize, maybeMaxSizeOrCb, maybeCb) {
        let handle = 'default';
        let maxValueSize = BLE_DEFAULT_CHUNK_BYTES;
        let updateValueCallback;
        if (typeof maybeCb === 'function') {
          handle = handleOrMaxSize ?? 'default';
          maxValueSize = maybeMaxSizeOrCb;
          updateValueCallback = maybeCb;
        } else {
          maxValueSize = handleOrMaxSize;
          updateValueCallback = maybeMaxSizeOrCb;
        }
        const peer = getOrCreatePeerSession(handle);
        peer.attachNotifySubscriber(maxValueSize, updateValueCallback);
      },
      onUnsubscribe(handle = 'default') {
        const peer = peerSessions.get(String(handle));
        if (peer) peer.detachNotifySubscriber();
      },
    });

    const statusChar = new Characteristic({
      uuid: BLE_STATUS_CHAR_UUID,
      properties: ['read', 'notify'],
      onReadRequest(handleOrOffset, maybeOffsetOrCb, maybeCb) {
        let offset = 0;
        let callback;
        if (typeof maybeCb === 'function') {
          offset = maybeOffsetOrCb || 0;
          callback = maybeCb;
        } else {
          offset = handleOrOffset || 0;
          callback = maybeOffsetOrCb;
        }
        const buf = buildStatusBuffer();
        if (offset > buf.length) {
          callback(Characteristic.RESULT_INVALID_OFFSET);
          return;
        }
        callback(Characteristic.RESULT_SUCCESS, buf.subarray(offset));
      },
      onSubscribe(_handleOrMaxSize, maybeMaxSizeOrCb, maybeCb) {
        statusUpdateCallback = typeof maybeCb === 'function' ? maybeCb : maybeMaxSizeOrCb;
      },
      onUnsubscribe() {
        statusUpdateCallback = null;
      },
    });

    return [
      new PrimaryService({
        uuid: BLE_SERVICE_UUID,
        characteristics: [commandChar, responseChar, statusChar],
      }),
    ];
  }

  let listenersAttached = false;

  function attachBlenoListeners(bleno) {
    if (listenersAttached) return;
    listenersAttached = true;

    bleno.on('stateChange', async (state) => {
      adapter.setState(state);
      logger.info('PC Bluetooth adapter state changed', { state });
      if (state === BLE_ADAPTER_STATES.POWERED_ON && running) {
        await beginAdvertising(bleno);
      } else if (state !== BLE_ADAPTER_STATES.POWERED_ON) {
        advertising = false;
      }
      notifySubscribers();
    });

    bleno.on('accept', (clientAddress, handle = 'default') => {
      const peer = getOrCreatePeerSession(handle, clientAddress);
      peer.peerAddress = clientAddress || peer.peerAddress;
      logger.info('BLE central connected', { handle: peer.handle });
      notifySubscribers();
    });

    bleno.on('mtuChange', (mtu) => {
      for (const peer of peerSessions.values()) {
        peer.setMtu(mtu);
      }
    });

    bleno.on('disconnect', async (_clientAddress, handle = 'default') => {
      const peer = peerSessions.get(String(handle));
      if (peer) {
        await peer.terminate('ble_link_lost');
      }
      notifySubscribers();
    });
  }

  async function beginAdvertising(bleno) {
    const services = buildGattServices(bleno);
    if (typeof bleno.setServicesAsync === 'function') {
      await bleno.setServicesAsync(services);
    } else {
      await new Promise((resolve, reject) => {
        bleno.setServices(services, (err) => (err ? reject(err) : resolve()));
      });
    }

    const advertisedName = config.pcName.slice(0, 20);
    if (typeof bleno.startAdvertisingAsync === 'function') {
      await bleno.startAdvertisingAsync(advertisedName, [BLE_SERVICE_UUID]);
    } else {
      await new Promise((resolve, reject) => {
        bleno.startAdvertising(advertisedName, [BLE_SERVICE_UUID], (err) =>
          err ? reject(err) : resolve()
        );
      });
    }
    advertising = true;
    recordSecurityEvent({
      level: 'info',
      type: 'BLE_ADVERTISING_STARTED',
      message: `Bluetooth BLE GATT service advertising (${advertisedName})`,
    });
  }

  async function start() {
    await adapter.probeHostAdapters();
    const loaded = adapter.loadNativePeripheral();
    if (!loaded.ok) {
      running = false;
      advertising = false;
      notifySubscribers();
      return {
        started: false,
        advertising: false,
        ...adapter.getCapabilityReport(),
      };
    }

    const bleno = loaded.bleno;
    attachBlenoListeners(bleno);
    running = true;

    const currentState = bleno.state || adapter.getCapabilityReport().adapterState;
    adapter.setState(currentState);

    if (currentState === BLE_ADAPTER_STATES.POWERED_ON) {
      try {
        await beginAdvertising(bleno);
      } catch (err) {
        logger.warn('Failed to start BLE GATT advertising immediately', {
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!telemetryTimer) {
      telemetryTimer = setInterval(async () => {
        const bleSessions = Array.from(peerSessions.values()).filter((p) => p.getActiveSession());
        if (bleSessions.length === 0) return;
        try {
          const pcInfo = await pcInfoService.getPCInfo({
            connectionStatus: CONNECTION_STATUS.CONNECTED,
            transport: TRANSPORT_TYPES.BLUETOOTH,
          });
          for (const peer of bleSessions) {
            const sess = peer.getActiveSession();
            if (sess) {
              await peer.sendEncryptedEnvelope(sess, MESSAGE_TYPES.MONITOR_METRICS, pcInfo);
            }
          }
        } catch {
          // Skip telemetry tick cleanly
        }
      }, 8000);
    }

    notifySubscribers();
    return {
      started: true,
      advertising,
      ...adapter.getCapabilityReport(),
    };
  }

  async function stopAllConnections(reason = 'stopped_by_owner') {
    let closedCount = 0;
    for (const peer of Array.from(peerSessions.values())) {
      if (peer.sessionId) closedCount += 1;
      await peer.terminate(reason);
    }
    peerSessions.clear();
    notifySubscribers();
    return closedCount;
  }

  async function stop() {
    running = false;
    advertising = false;

    if (telemetryTimer) {
      clearInterval(telemetryTimer);
      telemetryTimer = null;
    }

    await stopAllConnections('ble_server_stopped');

    const bleno = adapter.getBleno();
    if (bleno) {
      try {
        if (typeof bleno.stopAdvertisingAsync === 'function') {
          await bleno.stopAdvertisingAsync();
        } else if (typeof bleno.stopAdvertising === 'function') {
          await new Promise((res) => bleno.stopAdvertising(() => res()));
        }
      } catch {
        // Ignore stop advertising errors
      }
    }

    recordSecurityEvent({
      level: 'info',
      type: 'BLE_SERVER_STOPPED',
      message: 'PC Agent Bluetooth BLE service stopped',
    });
    notifySubscribers();
  }

  function getStateSnapshot() {
    const cap = adapter.getCapabilityReport();
    return {
      running,
      advertising,
      serviceUuid: BLE_SERVICE_UUID,
      activePeerCount: peerSessions.size,
      ...cap,
    };
  }

  return {
    adapter,
    start,
    stop,
    stopAllConnections,
    getStateSnapshot,
    getOrCreatePeerSession,
    handleCompleteReassembledMessage,
    subscribe(listener) {
      onStateSubscribers.add(listener);
      return () => onStateSubscribers.delete(listener);
    },
  };
}
