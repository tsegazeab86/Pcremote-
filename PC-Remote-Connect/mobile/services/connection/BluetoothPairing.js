import {
  BLE_COMMAND_CHAR_UUID,
  BLE_CONNECT_TIMEOUT_MS,
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_RESPONSE_CHAR_UUID,
  BLE_SERVICE_UUID,
  BLE_STATUS_CHAR_UUID,
  ERROR_CODES,
  MESSAGE_TYPES,
  computeAuthProof,
  constantTimeEqualStrings,
  createProtocolEnvelope,
  decodeBase64,
  deriveSessionKey,
  deriveSharedSecret,
  fragmentBlePayload,
  resolveSafeChunkBytes,
  validateBlePublicStatus,
  verifyAuthProof,
} from '@pc-remote-connect/shared';
import { BleFrameReassembler } from '@pc-remote-connect/shared';

const textDecoder = new TextDecoder();

/**
 * Establish BLE GATT link, discover characteristics, read public PC status metadata,
 * and subscribe to encrypted notifications on BLE_RESPONSE_CHAR_UUID.
 */
export async function openBleGattLink({
  bleManager,
  bleDeviceId,
  timeoutMs = BLE_CONNECT_TIMEOUT_MS,
  onNotificationEnvelope,
  onLinkLost,
}) {
  if (!bleManager || !bleDeviceId) {
    throw new Error('BLE manager and target device ID are required');
  }

  let connectedDevice = await Promise.race([
    bleManager.connectToDevice(bleDeviceId, { autoConnect: false }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('CONNECTION_TIMEOUT')), timeoutMs)),
  ]);

  connectedDevice = await connectedDevice.discoverAllServicesAndCharacteristics();

  let maxChunkBytes = BLE_DEFAULT_CHUNK_BYTES;
  if (typeof connectedDevice.requestMTU === 'function') {
    try {
      const updated = await connectedDevice.requestMTU(185);
      const negotiatedMtu = updated?.mtu || connectedDevice?.mtu || 23;
      maxChunkBytes = resolveSafeChunkBytes(negotiatedMtu - 3);
    } catch {
      maxChunkBytes = BLE_DEFAULT_CHUNK_BYTES;
    }
  }

  // Read public PC identity/status characteristic (optional validation step)
  let publicStatus = null;
  if (typeof connectedDevice.readCharacteristicForService === 'function') {
    try {
      const charRead = await connectedDevice.readCharacteristicForService(
        BLE_SERVICE_UUID,
        BLE_STATUS_CHAR_UUID
      );
      if (charRead?.value) {
        const json = JSON.parse(textDecoder.decode(decodeBase64(charRead.value)));
        const validated = validateBlePublicStatus(json);
        if (validated.success) {
          publicStatus = validated.data;
        }
      }
    } catch {
      publicStatus = null;
    }
  }

  const reassembler = new BleFrameReassembler();
  let outboundMsgId = 1;
  let closed = false;
  let currentOnNotification = onNotificationEnvelope;
  let currentOnLinkLost = onLinkLost;

  const monitorSub = connectedDevice.monitorCharacteristicForService(
    BLE_SERVICE_UUID,
    BLE_RESPONSE_CHAR_UUID,
    (error, characteristic) => {
      if (closed) return;
      if (error) {
        closed = true;
        currentOnLinkLost?.(error);
        return;
      }
      if (!characteristic?.value) return;
      const chunkRes = reassembler.pushChunk(characteristic.value);
      if (chunkRes.status === 'complete') {
        currentOnNotification?.(chunkRes.payload);
      }
    }
  );

  let disconnectSub = null;
  if (typeof bleManager.onDeviceDisconnected === 'function') {
    disconnectSub = bleManager.onDeviceDisconnected(bleDeviceId, (error) => {
      if (closed) return;
      closed = true;
      currentOnLinkLost?.(error);
    });
  }

  function setListeners(next = {}) {
    if (typeof next.onNotificationEnvelope === 'function') {
      currentOnNotification = next.onNotificationEnvelope;
    }
    if (typeof next.onLinkLost === 'function') {
      currentOnLinkLost = next.onLinkLost;
    }
  }

  async function writeEnvelope(envelope, { withoutResponse = false } = {}) {
    if (closed) {
      throw new Error('BLE link closed');
    }
    const { base64Frames } = fragmentBlePayload(envelope, {
      msgId: outboundMsgId++,
      maxChunkBytes,
    });

    for (const base64Chunk of base64Frames) {
      if (withoutResponse && typeof connectedDevice.writeCharacteristicWithoutResponseForService === 'function') {
        await connectedDevice.writeCharacteristicWithoutResponseForService(
          BLE_SERVICE_UUID,
          BLE_COMMAND_CHAR_UUID,
          base64Chunk
        );
      } else {
        await connectedDevice.writeCharacteristicWithResponseForService(
          BLE_SERVICE_UUID,
          BLE_COMMAND_CHAR_UUID,
          base64Chunk
        );
      }
    }
  }

  async function close() {
    if (closed) return;
    closed = true;
    reassembler.clear();
    try {
      monitorSub?.remove?.();
    } catch {
      // Ignore
    }
    try {
      disconnectSub?.remove?.();
    } catch {
      // Ignore
    }
    try {
      await bleManager.cancelDeviceConnection(bleDeviceId);
    } catch {
      // Ignore
    }
  }

  return {
    device: connectedDevice,
    bleDeviceId,
    maxChunkBytes,
    publicStatus,
    setListeners,
    writeEnvelope,
    close,
    isClosed: () => closed,
  };
}

/**
 * Perform Stage 8 Bluetooth pairing against a PC Agent using single-use pairing code + X25519 key agreement.
 */
export async function executeBlePairing({
  bleManager,
  bleDeviceId,
  pairingCode,
  expectedPcDeviceId,
  expectedPcPublicKey,
  identityManager,
  emitEvent,
  timeoutMs = 120000,
}) {
  if (!pairingCode || String(pairingCode).trim().length < 6) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      messageKey: 'dashboard.errors.invalidPairingCode',
    };
  }

  const identity = await identityManager.getOrCreateIdentity();
  const clientNonce = identityManager.createClientNonce();

  let link;
  let messageHandler = null;
  let closeHandler = null;

  try {
    link = await openBleGattLink({
      bleManager,
      bleDeviceId,
      onNotificationEnvelope: (env) => messageHandler?.(env),
      onLinkLost: () => closeHandler?.(),
    });
  } catch (err) {
    return {
      ok: false,
      code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
      messageKey:
        err?.message === 'CONNECTION_TIMEOUT'
          ? 'dashboard.errors.connectionTimeout'
          : 'dashboard.errors.bluetoothConnectFailed',
    };
  }

  if (
    expectedPcDeviceId &&
    link.publicStatus?.pcDeviceId &&
    link.publicStatus.pcDeviceId !== expectedPcDeviceId
  ) {
    await link.close();
    return {
      ok: false,
      code: ERROR_CODES.UNAUTHORIZED,
      messageKey: 'dashboard.errors.pcIdentityMismatch',
    };
  }

  return new Promise((resolve) => {
    let settled = false;

    const timer = setTimeout(async () => {
      if (settled) return;
      settled = true;
      await link.close();
      resolve({
        ok: false,
        code: ERROR_CODES.PAIRING_EXPIRED,
        messageKey: 'dashboard.errors.pairingTimedOut',
      });
    }, timeoutMs);

    const finish = async (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!result.ok) {
        await link.close();
      }
      resolve(result);
    };

    closeHandler = () => {
      finish({
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.bluetoothDisconnected',
      });
    };

    messageHandler = async (envelope) => {
      if (!envelope) return;

      if (envelope.type === MESSAGE_TYPES.PAIR_PENDING) {
        emitEvent?.({
          type: 'PAIR_PENDING',
          pcName: envelope.payload?.pcName || link.publicStatus?.deviceName,
          pcDeviceId: envelope.payload?.pcDeviceId || link.publicStatus?.pcDeviceId,
        });
        return;
      }

      if (envelope.type === MESSAGE_TYPES.PAIR_REJECT || envelope.type === MESSAGE_TYPES.ERROR) {
        const code = envelope.payload?.code || ERROR_CODES.PAIRING_REJECTED;
        finish({
          ok: false,
          code,
          messageKey:
            code === ERROR_CODES.PAIRING_EXPIRED
              ? 'dashboard.errors.pairingExpired'
              : code === ERROR_CODES.RATE_LIMITED
              ? 'dashboard.errors.requestInProgress'
              : 'dashboard.errors.pairingRejected',
        });
        return;
      }

      if (envelope.type === MESSAGE_TYPES.PAIR_APPROVE) {
        const { sessionId, expiresAt, serverNonce, serverProof, pcIdentity, pcInfo } =
          envelope.payload || {};

        if (!pcIdentity?.pcDeviceId || !pcIdentity?.pcPublicKey || !serverNonce || !serverProof) {
          finish({
            ok: false,
            code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
            messageKey: 'dashboard.errors.bluetoothPairingFailed',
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
          // Match PairingManager's session KDF context cleanly via active pairingId if provided or fallback
          const contextId = envelope.payload?.pairingId || pcIdentity.pcDeviceId;
          const sessionKey = deriveSessionKey(sharedSecret, clientNonce, serverNonce, contextId);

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
            bleDeviceId,
            lastTransport: 'BLUETOOTH',
          });

          finish({
            ok: true,
            link,
            sessionId,
            expiresAt,
            sessionKey,
            pcIdentity,
            pcInfo: pcInfo || null,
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

    const reqEnv = createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
      deviceId: identity.deviceId,
      deviceName: identity.deviceName,
      clientPublicKey: identity.publicKey,
      clientNonce,
      pairingCode: String(pairingCode).trim().toUpperCase(),
    });

    link.writeEnvelope(reqEnv).catch(() => {
      finish({
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.bluetoothPairingFailed',
      });
    });
  });
}

/**
 * Re-authenticate an already trusted PC over BLE GATT via X25519 challenge-response (`AUTH_SESSION`).
 */
export async function executeBleSessionAuth({
  bleManager,
  bleDeviceId,
  trustedPC,
  identityManager,
  timeoutMs = 12000,
}) {
  const identity = await identityManager.getOrCreateIdentity();
  const clientNonce = identityManager.createClientNonce();

  let link;
  let messageHandler = null;
  let closeHandler = null;

  try {
    link = await openBleGattLink({
      bleManager,
      bleDeviceId,
      timeoutMs,
      onNotificationEnvelope: (env) => messageHandler?.(env),
      onLinkLost: () => closeHandler?.(),
    });
  } catch (err) {
    return {
      ok: false,
      code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
      messageKey:
        err?.message === 'CONNECTION_TIMEOUT'
          ? 'dashboard.errors.connectionTimeout'
          : 'dashboard.errors.bluetoothConnectFailed',
    };
  }

  return new Promise((resolve) => {
    let settled = false;
    let pendingChallenge = null;

    const timer = setTimeout(async () => {
      if (settled) return;
      settled = true;
      await link.close();
      resolve({
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.connectionTimeout',
      });
    }, timeoutMs);

    const finish = async (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!result.ok) {
        await link.close();
      }
      resolve(result);
    };

    closeHandler = () => {
      finish({
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        messageKey: 'dashboard.errors.bluetoothDisconnected',
      });
    };

    messageHandler = async (envelope) => {
      if (!envelope) return;

      if (envelope.type === MESSAGE_TYPES.ERROR) {
        const code = envelope.payload?.code || ERROR_CODES.UNAUTHORIZED;
        if (code === ERROR_CODES.PAIRING_REQUIRED && trustedPC?.pcDeviceId) {
          await identityManager.removeTrustedPC(trustedPC.pcDeviceId);
        }
        finish({
          ok: false,
          code,
          messageKey:
            code === ERROR_CODES.PAIRING_REQUIRED
              ? 'dashboard.errors.pairingRequired'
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
          const sharedSecret = deriveSharedSecret(trustedPC.pcPublicKey, identity.secretKey);
          const sessionKey = deriveSessionKey(sharedSecret, clientNonce, serverNonce, challengeId);
          const proof = computeAuthProof(sessionKey, 'client', serverNonce);
          pendingChallenge = { challengeId, sessionKey };

          await link.writeEnvelope(
            createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
              step: 'prove',
              deviceId: identity.deviceId,
              challengeId,
              proof,
            })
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
        const { sessionId, expiresAt, serverProof, pcIdentity, pcInfo } = envelope.payload || {};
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
          bleDeviceId,
          lastTransport: 'BLUETOOTH',
        });

        finish({
          ok: true,
          link,
          sessionId,
          expiresAt,
          sessionKey: pendingChallenge.sessionKey,
          pcIdentity,
          pcInfo: pcInfo || null,
        });
      }
    };

    link
      .writeEnvelope(
        createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
          step: 'init',
          deviceId: identity.deviceId,
          clientNonce,
        })
      )
      .catch(() => {
        finish({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          messageKey: 'dashboard.errors.bluetoothConnectFailed',
        });
      });
  });
}
