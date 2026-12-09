import {
  BLE_COMMAND_QUEUE_LIMIT,
  BLE_MAX_MESSAGE_BYTES,
  BLE_POINTER_THROTTLE_MS,
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  createProtocolEnvelope,
  decryptSessionMessage,
  encryptSessionMessage,
  validatePCInfo,
  validateProtocolEnvelope,
  validateRemoteControlCommand,
} from '@pc-remote-connect/shared';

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
 * Authenticated BLE GATT session runner:
 * - Bounded command queue (prevents unbounded BLE backlog)
 * - Throttles & coalesces rapid mouse.move events for BLE ATT bandwidth
 * - Encrypts every frame with XSalsa20-Poly1305 AEAD & tracks real COMMAND_RESULT acks
 */
export function createBluetoothSession({
  link,
  sessionId,
  expiresAt,
  sessionKey,
  pcDeviceId,
  onRevoked,
  onMetrics,
  onDisconnected,
}) {
  let outboundSeq = 0;
  let lastInboundSeq = 0;
  let closed = false;

  const pendingAcks = new Map();
  const txQueue = [];
  let draining = false;

  let pendingPointerDelta = null;
  let pointerTimer = null;
  let pointerWaiters = [];

  function rejectAllPending(code = ERROR_CODES.TRANSPORT_UNAVAILABLE, message = 'Bluetooth session closed') {
    for (const [, pending] of pendingAcks.entries()) {
      clearTimeout(pending.timer);
      pending.resolve({ ok: false, code, message });
    }
    pendingAcks.clear();

    while (txQueue.length > 0) {
      const item = txQueue.shift();
      item.resolve({ ok: false, code, message });
    }

    if (pointerTimer) {
      clearTimeout(pointerTimer);
      pointerTimer = null;
    }
    while (pointerWaiters.length > 0) {
      const resolve = pointerWaiters.shift();
      resolve({ ok: false, code, message });
    }
    pendingPointerDelta = null;
  }

  function handleIncomingEnvelope(envelope) {
    if (closed || !envelope) return;

    if (envelope.type === MESSAGE_TYPES.AUTH_REVOKE) {
      closed = true;
      rejectAllPending(ERROR_CODES.UNAUTHORIZED, 'Session ended on Windows PC.');
      link.close();
      onRevoked?.(envelope.payload?.reason || 'revoked');
      return;
    }

    if (envelope.type !== MESSAGE_TYPES.ENCRYPTED_ENVELOPE) {
      return;
    }

    const decrypted = decryptSessionMessage(sessionKey, envelope.payload, lastInboundSeq);
    if (!decrypted.ok) return;
    lastInboundSeq = decrypted.seq;

    const innerCheck = validateProtocolEnvelope(decrypted.data);
    if (!innerCheck.success) return;
    const inner = innerCheck.data;

    if (inner.type === MESSAGE_TYPES.COMMAND_RESULT) {
      const reqId = inner.payload?.requestId;
      const pending = reqId ? pendingAcks.get(reqId) : null;
      if (pending) {
        clearTimeout(pending.timer);
        pendingAcks.delete(reqId);
        pending.resolve({
          ok: Boolean(inner.payload?.ok),
          code: inner.payload?.code || null,
          message: inner.payload?.message || null,
          mediaInfo: inner.payload?.mediaInfo || null,
          clipboardData: inner.payload?.clipboardData || null,
          appList: inner.payload?.appList || null,
        });
      }
      return;
    }

    if (inner.type === MESSAGE_TYPES.MONITOR_METRICS) {
      const parsedInfo = validatePCInfo(inner.payload);
      if (parsedInfo.success) {
        onMetrics?.(parsedInfo.data);
      }
    }
  }

  async function drainQueue() {
    if (draining || closed) return;
    draining = true;

    try {
      while (txQueue.length > 0 && !closed && !link.isClosed()) {
        const job = txQueue.shift();
        try {
          await link.writeEnvelope(job.outerEnvelope, { withoutResponse: job.withoutResponse });
        } catch {
          const pending = pendingAcks.get(job.requestId);
          if (pending) {
            clearTimeout(pending.timer);
            pendingAcks.delete(job.requestId);
            pending.resolve({
              ok: false,
              code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
              message: 'Bluetooth write failed.',
            });
          }
        }
      }
    } finally {
      draining = false;
    }
  }

  function enqueueCommand(commandObj) {
    if (closed || link.isClosed()) {
      return Promise.resolve({
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: 'Bluetooth session is not connected.',
      });
    }

    if (txQueue.length >= BLE_COMMAND_QUEUE_LIMIT) {
      return Promise.resolve({
        ok: false,
        code: ERROR_CODES.RATE_LIMITED,
        message: 'Bluetooth command queue full; wait briefly before sending more commands.',
      });
    }

    const innerType = mapCommandToMessageType(commandObj.type);
    const innerEnvelope = createProtocolEnvelope(innerType, commandObj);
    outboundSeq += 1;
    const encrypted = encryptSessionMessage(sessionKey, outboundSeq, innerEnvelope);
    const outerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);

    const estimatedBytes = JSON.stringify(outerEnvelope).length;
    if (estimatedBytes > BLE_MAX_MESSAGE_BYTES) {
      return Promise.resolve({
        ok: false,
        code: ERROR_CODES.MESSAGE_TOO_LARGE,
        message: 'Command payload exceeds Bluetooth message size limit.',
      });
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingAcks.delete(innerEnvelope.id);
        resolve({
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Bluetooth command acknowledgment timed out.',
        });
      }, 6000);

      pendingAcks.set(innerEnvelope.id, { resolve, timer });
      txQueue.push({
        requestId: innerEnvelope.id,
        outerEnvelope,
        withoutResponse: commandObj.type === MOUSE_COMMAND_TYPES.MOVE,
        resolve,
      });
      drainQueue();
    });
  }

  function flushPointerMove() {
    pointerTimer = null;
    if (!pendingPointerDelta) return;

    const deltaX = Math.max(-250, Math.min(250, Math.round(pendingPointerDelta.deltaX)));
    const deltaY = Math.max(-250, Math.min(250, Math.round(pendingPointerDelta.deltaY)));
    pendingPointerDelta = null;

    const waiters = pointerWaiters;
    pointerWaiters = [];

    if (deltaX === 0 && deltaY === 0) {
      waiters.forEach((res) => res({ ok: true }));
      return;
    }

    enqueueCommand({
      version: PROTOCOL_VERSION,
      type: MOUSE_COMMAND_TYPES.MOVE,
      payload: { deltaX, deltaY },
    }).then((result) => {
      waiters.forEach((res) => res(result));
    });
  }

  function send(command) {
    const valid = validateRemoteControlCommand(command);
    if (!valid.success) {
      return Promise.resolve({
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Invalid remote command payload.',
      });
    }

    // Coalesce high-frequency mouse.move bursts to preserve BLE responsiveness
    if (valid.data.type === MOUSE_COMMAND_TYPES.MOVE) {
      if (!pendingPointerDelta) {
        pendingPointerDelta = { deltaX: 0, deltaY: 0 };
      }
      pendingPointerDelta.deltaX += valid.data.payload.deltaX;
      pendingPointerDelta.deltaY += valid.data.payload.deltaY;

      return new Promise((resolve) => {
        pointerWaiters.push(resolve);
        if (!pointerTimer) {
          pointerTimer = setTimeout(flushPointerMove, BLE_POINTER_THROTTLE_MS);
        }
      });
    }

    return enqueueCommand(valid.data);
  }

  async function close(reason = 'user_disconnect') {
    if (closed) return;
    closed = true;
    rejectAllPending(ERROR_CODES.TRANSPORT_UNAVAILABLE, reason);
    await link.close();
    onDisconnected?.(reason);
  }

  return {
    sessionId,
    expiresAt,
    pcDeviceId,
    handleIncomingEnvelope,
    handleLinkLost() {
      if (closed) return;
      closed = true;
      rejectAllPending(ERROR_CODES.TRANSPORT_UNAVAILABLE, 'Bluetooth connection lost.');
      onDisconnected?.('ble_link_lost');
    },
    send,
    async requestMonitorMetrics() {
      if (closed || link.isClosed()) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Bluetooth session is not connected.',
        };
      }
      const innerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.MONITOR_REQUEST, {});
      outboundSeq += 1;
      const encrypted = encryptSessionMessage(sessionKey, outboundSeq, innerEnvelope);
      const outerEnvelope = createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);
      try {
        await link.writeEnvelope(outerEnvelope, { withoutResponse: false });
        return { ok: true };
      } catch {
        return {
          ok: false,
          code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
          message: 'Bluetooth monitor request failed.',
        };
      }
    },
    close,
  };
}
