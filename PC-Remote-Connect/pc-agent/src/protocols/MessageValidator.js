import {
  ERROR_CODES,
  PROTOCOL_VERSION,
  decryptSessionMessage,
  isProtocolCompatible,
  validateEncryptedEnvelopePayload,
  validateProtocolEnvelope,
  validateRemoteControlCommand,
} from '@pc-remote-connect/shared';

/**
 * Safely parses, size-checks, decrypts, and Zod-validates incoming WebSocket frames.
 */
export function parseAndValidateRawFrame(rawData, maxMessageBytes) {
  let text;
  if (typeof rawData === 'string') {
    text = rawData;
  } else if (Buffer.isBuffer(rawData)) {
    if (rawData.byteLength > maxMessageBytes) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'Message exceeds maximum allowed size.',
      };
    }
    text = rawData.toString('utf8');
  } else {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      message: 'Unsupported WebSocket frame type.',
    };
  }

  if (Buffer.byteLength(text, 'utf8') > maxMessageBytes) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      message: 'Message exceeds maximum allowed size.',
    };
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(text);
  } catch {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      message: 'Malformed JSON payload.',
    };
  }

  if (parsedJson?.version !== undefined) {
    const compat = isProtocolCompatible(parsedJson.version, PROTOCOL_VERSION);
    if (!compat.compatible) {
      return {
        ok: false,
        code: ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION,
        message: compat.message,
      };
    }
  }

  const envelopeResult = validateProtocolEnvelope(parsedJson);
  if (!envelopeResult.success) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      message: 'Protocol envelope failed validation.',
    };
  }

  return {
    ok: true,
    envelope: envelopeResult.data,
  };
}

export function decryptAndValidateSessionEnvelope(session, encryptedPayload) {
  const schemaCheck = validateEncryptedEnvelopePayload(encryptedPayload);
  if (!schemaCheck.success) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      message: 'Encrypted envelope format invalid.',
    };
  }

  const decrypted = decryptSessionMessage(
    session.sessionKey,
    schemaCheck.data,
    session.lastInboundSeq
  );
  if (!decrypted.ok) {
    return {
      ok: false,
      code: ERROR_CODES.UNAUTHORIZED,
      message: decrypted.reason || 'Failed to authenticate encrypted frame.',
    };
  }

  session.lastInboundSeq = decrypted.seq;

  const innerCheck = validateProtocolEnvelope(decrypted.data);
  if (!innerCheck.success) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
      message: 'Inner decrypted message envelope failed validation.',
    };
  }

  return {
    ok: true,
    envelope: innerCheck.data,
  };
}

export function validateControlCommandPayload(payload) {
  const result = validateRemoteControlCommand(payload);
  if (!result.success) {
    return {
      ok: false,
      code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
      message: 'Command rejected by allowlist and Zod validation.',
    };
  }
  return {
    ok: true,
    command: result.data,
  };
}
