import { PRESENTATION_COMMAND_TYPES, PROTOCOL_VERSION } from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

export function createPresentationService(connectionManager = defaultConnectionManager) {
  function send(type) {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type,
      payload: {},
    });
  }

  return {
    nextSlide: () => send(PRESENTATION_COMMAND_TYPES.NEXT),
    previousSlide: () => send(PRESENTATION_COMMAND_TYPES.PREVIOUS),
    startSlideshow: () => send(PRESENTATION_COMMAND_TYPES.START),
    endSlideshow: () => send(PRESENTATION_COMMAND_TYPES.END),
    toggleBlackScreen: () => send(PRESENTATION_COMMAND_TYPES.BLACK_SCREEN),
  };
}

export const defaultPresentationService = createPresentationService();
