/**
 * Allowlisted message types for PC Remote Connect protocol v1.0.0.
 * Remote execution is strictly limited to explicit message types validated on both sides.
 */
export const MESSAGE_TYPES = Object.freeze({
  // System & Health
  PING: 'SYSTEM_PING',
  PONG: 'SYSTEM_PONG',
  HEALTH_CHECK: 'SYSTEM_HEALTH_CHECK',
  ERROR: 'SYSTEM_ERROR',

  // Pairing & Authentication (Stage 7+)
  PAIR_REQUEST: 'AUTH_PAIR_REQUEST',
  PAIR_CHALLENGE: 'AUTH_PAIR_CHALLENGE',
  PAIR_PENDING: 'AUTH_PAIR_PENDING',
  PAIR_APPROVE: 'AUTH_PAIR_APPROVE',
  PAIR_REJECT: 'AUTH_PAIR_REJECT',
  AUTH_SESSION: 'AUTH_SESSION',
  SESSION_READY: 'AUTH_SESSION_READY',
  AUTH_REVOKE: 'AUTH_REVOKE',
  ENCRYPTED_ENVELOPE: 'SEC_ENCRYPTED_ENVELOPE',

  // Input & Media (Stage 5-7+)
  MOUSE_MOVE: 'INPUT_MOUSE_MOVE',
  MOUSE_CLICK: 'INPUT_MOUSE_CLICK',
  MOUSE_SCROLL: 'INPUT_MOUSE_SCROLL',
  KEY_PRESS: 'INPUT_KEY_PRESS',
  KEY_TEXT: 'INPUT_KEY_TEXT',
  MEDIA_COMMAND: 'MEDIA_COMMAND',
  COMMAND_RESULT: 'CONTROL_COMMAND_RESULT',

  // Monitoring & Screen & Stage 10 Controllers/Files (Stage 7 metrics + Stage 9-10)
  MONITOR_REQUEST: 'MONITOR_REQUEST',
  MONITOR_METRICS: 'MONITOR_METRICS',
  SCREEN_CONTROL: 'SCREEN_CONTROL',
  SCREEN_FRAME: 'SCREEN_FRAME',
  SCREEN_ERROR: 'SCREEN_ERROR',
  CLIPBOARD_COMMAND: 'CLIPBOARD_COMMAND',
  PRESENTATION_COMMAND: 'PRESENTATION_COMMAND',
  BROWSER_COMMAND: 'BROWSER_COMMAND',
  LAUNCHER_COMMAND: 'LAUNCHER_COMMAND',
  GAMEPAD_COMMAND: 'GAMEPAD_COMMAND',
  FILE_TRANSFER_INIT: 'FILE_TRANSFER_INIT',
  FILE_TRANSFER_COMMAND: 'FILE_TRANSFER_COMMAND',
  POWER_ACTION: 'POWER_ACTION',
});

/**
 * Explicit allowlisted mouse command actions for Stage 5+ touchpad control.
 */
export const MOUSE_COMMAND_TYPES = Object.freeze({
  MOVE: 'mouse.move',
  CLICK: 'mouse.click',
  DOUBLE_CLICK: 'mouse.doubleClick',
  RIGHT_CLICK: 'mouse.rightClick',
  MIDDLE_CLICK: 'mouse.middleClick',
  SCROLL: 'mouse.scroll',
  RELEASE_ALL: 'mouse.releaseAll',
});

/**
 * Explicit allowlisted keyboard command actions for Stage 6+ smart keyboard control.
 */
export const KEYBOARD_COMMAND_TYPES = Object.freeze({
  TEXT: 'keyboard.text',
  KEY: 'keyboard.key',
  KEY_DOWN: 'keyboard.keyDown',
  KEY_UP: 'keyboard.keyUp',
  SHORTCUT: 'keyboard.shortcut',
  RELEASE_ALL: 'keyboard.releaseAll',
});

export const MAX_KEYBOARD_TEXT_LENGTH = 500;

export const ALLOWED_MODIFIER_KEYS = Object.freeze(['ctrl', 'alt', 'shift', 'win']);

export const ALLOWED_SPECIAL_KEYS = Object.freeze([
  'enter',
  'escape',
  'backspace',
  'tab',
  'space',
  'delete',
  'home',
  'end',
  'pageUp',
  'pageDown',
  'arrowUp',
  'arrowDown',
  'arrowLeft',
  'arrowRight',
]);

export const ALLOWED_FUNCTION_KEYS = Object.freeze([
  'f1',
  'f2',
  'f3',
  'f4',
  'f5',
  'f6',
  'f7',
  'f8',
  'f9',
  'f10',
  'f11',
  'f12',
]);

export const ALLOWED_SHORTCUT_IDS = Object.freeze([
  'ctrl+c',
  'ctrl+v',
  'ctrl+x',
  'ctrl+a',
  'ctrl+z',
  'ctrl+s',
  'ctrl+f',
  'alt+tab',
  'alt+f4',
  'win+d',
  'win+e',
]);

/**
 * Explicit allowlisted media command actions for Stage 6+ media control.
 */
export const MEDIA_COMMAND_TYPES = Object.freeze({
  PLAY: 'media.play',
  PAUSE: 'media.pause',
  TOGGLE: 'media.toggle',
  PREVIOUS: 'media.previous',
  NEXT: 'media.next',
  STOP: 'media.stop',
  VOLUME_UP: 'media.volumeUp',
  VOLUME_DOWN: 'media.volumeDown',
  MUTE: 'media.mute',
  UNMUTE: 'media.unmute',
  GET_STATUS: 'media.getStatus',
});

/**
 * Explicit allowlisted Stage 9 screen preview & streaming control actions.
 */
export const SCREEN_COMMAND_TYPES = Object.freeze({
  START: 'screen.start',
  STOP: 'screen.stop',
  CONFIGURE: 'screen.configure',
  STATUS: 'screen.status',
  FRAME: 'screen.frame',
  ERROR: 'screen.error',
});

/**
 * Explicit allowlisted Stage 10 controller, file transfer, power, and voice intent enums.
 */
export const CLIPBOARD_COMMAND_TYPES = Object.freeze({
  GET: 'clipboard.get',
  SET: 'clipboard.set',
});

export const MAX_CLIPBOARD_TEXT_LENGTH = 8192;

export const PRESENTATION_COMMAND_TYPES = Object.freeze({
  NEXT: 'presentation.next',
  PREVIOUS: 'presentation.previous',
  START: 'presentation.start',
  END: 'presentation.end',
  BLACK_SCREEN: 'presentation.blackScreen',
});

export const BROWSER_COMMAND_TYPES = Object.freeze({
  BACK: 'browser.back',
  FORWARD: 'browser.forward',
  REFRESH: 'browser.refresh',
  SCROLL_UP: 'browser.scrollUp',
  SCROLL_DOWN: 'browser.scrollDown',
  NEW_TAB: 'browser.newTab',
  CLOSE_TAB: 'browser.closeTab',
  NEXT_TAB: 'browser.nextTab',
  PREV_TAB: 'browser.prevTab',
});

export const LAUNCHER_COMMAND_TYPES = Object.freeze({
  LIST: 'launcher.list',
  LAUNCH: 'launcher.launch',
  ADD_SHORTCUT: 'launcher.addShortcut',
  REMOVE_SHORTCUT: 'launcher.removeShortcut',
});

export const GAMEPAD_BUTTONS = Object.freeze([
  'a',
  'b',
  'x',
  'y',
  'up',
  'down',
  'left',
  'right',
  'lb',
  'rb',
  'start',
  'back',
]);

export const GAMEPAD_COMMAND_TYPES = Object.freeze({
  STATE: 'gamepad.state',
  BUTTON_DOWN: 'gamepad.buttonDown',
  BUTTON_UP: 'gamepad.buttonUp',
  RELEASE_ALL: 'gamepad.releaseAll',
});

export const FILE_COMMAND_TYPES = Object.freeze({
  LIST: 'file.list',
  UPLOAD_INIT: 'file.uploadInit',
  UPLOAD_CHUNK: 'file.uploadChunk',
  UPLOAD_COMPLETE: 'file.uploadComplete',
  DOWNLOAD_INIT: 'file.downloadInit',
  DOWNLOAD_CHUNK: 'file.downloadChunk',
  CANCEL: 'file.cancel',
  HISTORY: 'file.history',
});

export const POWER_COMMAND_TYPES = Object.freeze({
  LOCK: 'power.lock',
  SLEEP: 'power.sleep',
  RESTART: 'power.restart',
  SHUTDOWN: 'power.shutdown',
});

export const VOICE_INTENT_TYPES = Object.freeze({
  OPEN_HOME: 'voice.openHome',
  OPEN_TOUCHPAD: 'voice.openTouchpad',
  OPEN_KEYBOARD: 'voice.openKeyboard',
  OPEN_SCREEN: 'voice.openScreen',
  MEDIA_PLAY_PAUSE: 'voice.mediaToggle',
  MEDIA_PREVIOUS: 'voice.mediaPrevious',
  MEDIA_NEXT: 'voice.mediaNext',
  VOLUME_UP: 'voice.volumeUp',
  VOLUME_DOWN: 'voice.volumeDown',
  MUTE: 'voice.mute',
  UNMUTE: 'voice.unmute',
  SCROLL_UP: 'voice.scrollUp',
  SCROLL_DOWN: 'voice.scrollDown',
  PC_STATUS: 'voice.pcStatus',
  DISCONNECT_PC: 'voice.disconnectPc',
});



