import { ERROR_CODES, MEDIA_COMMAND_TYPES } from '@pc-remote-connect/shared';
import { KEY_TO_VK, makeKeyVkInput } from './WindowsInputDriver.js';

const MEDIA_VK_MAP = Object.freeze({
  [MEDIA_COMMAND_TYPES.PLAY]: KEY_TO_VK.mediaPlayPause,
  [MEDIA_COMMAND_TYPES.PAUSE]: KEY_TO_VK.mediaPlayPause,
  [MEDIA_COMMAND_TYPES.TOGGLE]: KEY_TO_VK.mediaPlayPause,
  [MEDIA_COMMAND_TYPES.PREVIOUS]: KEY_TO_VK.mediaPrevious,
  [MEDIA_COMMAND_TYPES.NEXT]: KEY_TO_VK.mediaNext,
  [MEDIA_COMMAND_TYPES.STOP]: KEY_TO_VK.mediaStop,
  [MEDIA_COMMAND_TYPES.VOLUME_UP]: KEY_TO_VK.volumeUp,
  [MEDIA_COMMAND_TYPES.VOLUME_DOWN]: KEY_TO_VK.volumeDown,
  [MEDIA_COMMAND_TYPES.MUTE]: KEY_TO_VK.volumeMute,
  [MEDIA_COMMAND_TYPES.UNMUTE]: KEY_TO_VK.volumeMute,
});

export class MediaController {
  constructor(inputDriver) {
    this.driver = inputDriver;
  }

  execute(command) {
    const { type } = command;

    if (type === MEDIA_COMMAND_TYPES.GET_STATUS) {
      // Honest reporting: standard Win32 virtual media keys do not expose track metadata without GSMTC integration.
      return {
        ok: true,
        supported: this.driver.isSupported(),
        mediaInfo: {
          title: null,
          artist: null,
          album: null,
          playbackStatus: 'unknown',
          isMuted: null,
          volumeLevel: null,
        },
        message: 'Media hardware keys ready; Windows track metadata query is not available over basic Win32 media keys.',
      };
    }

    const vk = MEDIA_VK_MAP[type];
    if (!vk) {
      return {
        ok: false,
        code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
        message: `Unsupported media command: ${type}`,
      };
    }

    const result = this.driver.dispatchInputs([
      makeKeyVkInput(vk, false),
      makeKeyVkInput(vk, true),
    ]);

    if (!result.ok) {
      return result;
    }

    return {
      ok: true,
      executed: true,
      note:
        type === MEDIA_COMMAND_TYPES.MUTE || type === MEDIA_COMMAND_TYPES.UNMUTE
          ? 'Sent Windows hardware volume mute key.'
          : undefined,
    };
  }
}
