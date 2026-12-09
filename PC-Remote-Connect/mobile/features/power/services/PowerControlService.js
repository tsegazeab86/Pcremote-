import { POWER_COMMAND_TYPES, PROTOCOL_VERSION } from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

export function createPowerControlService(connectionManager = defaultConnectionManager) {
  function executeConfirmedPowerAction(type, confirmed) {
    if (confirmed !== true) {
      return Promise.resolve({
        ok: false,
        messageKey: 'power.errors.confirmationRequired',
      });
    }
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type,
      payload: { confirmed: true },
    });
  }

  return {
    lockPc: (confirmed) => executeConfirmedPowerAction(POWER_COMMAND_TYPES.LOCK, confirmed),
    sleepPc: (confirmed) => executeConfirmedPowerAction(POWER_COMMAND_TYPES.SLEEP, confirmed),
    restartPc: (confirmed) => executeConfirmedPowerAction(POWER_COMMAND_TYPES.RESTART, confirmed),
    shutdownPc: (confirmed) => executeConfirmedPowerAction(POWER_COMMAND_TYPES.SHUTDOWN, confirmed),
  };
}

export const defaultPowerControlService = createPowerControlService();
