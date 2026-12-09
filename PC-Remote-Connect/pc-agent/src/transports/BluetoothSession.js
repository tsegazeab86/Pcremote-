import {
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_MAX_MESSAGE_BYTES,
  BleFrameReassembler,
  ERROR_CODES,
  MESSAGE_TYPES,
  createProtocolEnvelope,
  encryptSessionMessage,
  fragmentBlePayload,
  resolveSafeChunkBytes,
} from '@pc-remote-connect/shared';

/**
 * Manages a single connected BLE central handle: fragmented RX/TX, AEAD session binding,
 * bounded queue safety, and automatic modifier cleanup on disconnect/revocation.
 */
export class BluetoothPeerSession {
  constructor({ handle, peerAddress, sessionManager, commandDispatcher, onRevokedClose }) {
    this.handle = handle ?? 'default';
    this.peerAddress = peerAddress || `ble:${this.handle}`;
    this.sessionManager = sessionManager;
    this.commandDispatcher = commandDispatcher;
    this.onRevokedClose = onRevokedClose || (() => {});

    this.reassembler = new BleFrameReassembler({
      maxMessageBytes: BLE_MAX_MESSAGE_BYTES,
    });
    this.sessionId = null;
    this.notifyCallback = null;
    this.maxNotifyBytes = BLE_DEFAULT_CHUNK_BYTES;
    this.outboundMsgId = 1;
    this.closed = false;
  }

  attachNotifySubscriber(maxValueSize, updateValueCallback) {
    this.maxNotifyBytes = resolveSafeChunkBytes(maxValueSize || BLE_DEFAULT_CHUNK_BYTES);
    this.notifyCallback = updateValueCallback;
  }

  detachNotifySubscriber() {
    this.notifyCallback = null;
  }

  setMtu(mtu) {
    if (typeof mtu === 'number' && mtu > 23) {
      // ATT Write/Notify overhead is 3 bytes
      this.maxNotifyBytes = resolveSafeChunkBytes(mtu - 3);
    }
  }

  bindAuthenticatedSession(session) {
    this.sessionId = session.sessionId;
    session.transport = 'BLUETOOTH';
    session.connectionRef = this;
  }

  getActiveSession() {
    if (!this.sessionId) return null;
    return this.sessionManager.getSession(this.sessionId);
  }

  pushIncomingChunk(rawChunk) {
    return this.reassembler.pushChunk(rawChunk);
  }

  async sendEnvelope(type, payload = {}, id) {
    if (this.closed || typeof this.notifyCallback !== 'function') {
      return false;
    }

    const envelope = createProtocolEnvelope(type, payload, id ? { id } : undefined);
    const { frames } = fragmentBlePayload(envelope, {
      msgId: this.outboundMsgId++,
      maxChunkBytes: this.maxNotifyBytes,
    });

    for (const chunk of frames) {
      if (this.closed || typeof this.notifyCallback !== 'function') {
        return false;
      }
      this.notifyCallback(Buffer.from(chunk));
    }
    return true;
  }

  async sendEncryptedEnvelope(session, type, payload = {}, id) {
    if (!session || session.revoked || this.closed) return false;
    const inner = createProtocolEnvelope(type, payload, id ? { id } : undefined);
    const seq = this.sessionManager.nextOutboundSeq(session.sessionId);
    const encrypted = encryptSessionMessage(session.sessionKey, seq, inner);
    return this.sendEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encrypted);
  }

  async sendError(code, message, session = null) {
    const payload = {
      code,
      message,
      recoverable: code !== ERROR_CODES.UNAUTHORIZED && code !== ERROR_CODES.PAIRING_REQUIRED,
    };
    if (session && !session.revoked) {
      return this.sendEncryptedEnvelope(session, MESSAGE_TYPES.ERROR, payload);
    }
    return this.sendEnvelope(MESSAGE_TYPES.ERROR, payload);
  }

  async terminate(reason = 'ble_disconnected') {
    if (this.closed) return;
    if (this.notifyCallback) {
      try {
        await this.sendEnvelope(MESSAGE_TYPES.AUTH_REVOKE, {
          reason,
          message: 'Bluetooth session ended on Windows PC.',
        });
      } catch {
        // Ignore notify error during disconnect
      }
    }
    this.closed = true;
    this.reassembler.clear();
    this.notifyCallback = null;

    if (this.sessionId) {
      const sid = this.sessionId;
      this.sessionId = null;
      const sess = this.sessionManager.getSession(sid);
      if (sess) {
        this.commandDispatcher.cleanupSession(sess);
        this.sessionManager.revokeSession(sid, reason);
      }
    }
    this.onRevokedClose(this.handle, reason);
  }
}
