import {
  CONNECTION_STATUS,
  ERROR_CODES,
  MESSAGE_TYPES,
  TRANSPORT_TYPES,
} from '@pc-remote-connect/shared';

/**
 * Coordinates BLE pairing through the existing PairingManager + DeviceRegistry.
 * OS-level Bluetooth bonding NEVER grants control authorization on its own.
 */
export function createBluetoothPairingHandler({
  pairingManager,
  pcInfoService,
  notifySubscribers,
}) {
  return {
    handlePairRequest(bleSession, envelope) {
      const submission = pairingManager.submitPairingRequest(
        envelope.payload,
        { remoteIp: bleSession.peerAddress, ws: bleSession },
        async (decision) => {
          if (!decision.approved) {
            await bleSession.sendEnvelope(MESSAGE_TYPES.PAIR_REJECT, {
              code: decision.code || ERROR_CODES.PAIRING_REJECTED,
              message: decision.message || 'Pairing rejected.',
            });
            return;
          }

          bleSession.bindAuthenticatedSession(decision.session);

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

          await bleSession.sendEnvelope(MESSAGE_TYPES.PAIR_APPROVE, {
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
        return bleSession.sendEnvelope(MESSAGE_TYPES.PAIR_REJECT, {
          code: submission.code,
          message: submission.message,
        });
      }

      return bleSession.sendEnvelope(MESSAGE_TYPES.PAIR_PENDING, {
        requestId: submission.requestId,
        pcName: submission.pcName,
        pcDeviceId: submission.pcDeviceId,
        message: 'Awaiting approval on Windows PC.',
      });
    },
  };
}
