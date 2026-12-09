import {
  ALLOWED_SHORTCUT_IDS,
  KEYBOARD_COMMAND_TYPES,
  LAUNCHER_COMMAND_TYPES,
  MACRO_ACTION_CATEGORIES,
  MACRO_ALLOWED_MEDIA_ACTIONS,
  MACRO_ALLOWED_MOUSE_CLICKS,
  MACRO_ALLOWED_NAV_ROUTES,
  MACRO_ALLOWED_PRESENTATION_ACTIONS,
  MACRO_ERROR_CODES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  isMacroActionSensitive,
  validateMacroAction,
} from '@pc-remote-connect/shared';

export const ACTION_CATEGORY_METADATA = Object.freeze([
  {
    category: MACRO_ACTION_CATEGORIES.MOUSE_CLICK,
    titleKey: 'macros.categories.mouse_click',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.MOUSE_CLICK,
      label: 'Mouse Click',
      params: { command: MOUSE_COMMAND_TYPES.CLICK },
      delayMs: 200,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
    titleKey: 'macros.categories.keyboard_shortcut',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT,
      label: 'Ctrl + C',
      params: { shortcutId: ALLOWED_SHORTCUT_IDS[0] },
      delayMs: 200,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.TEXT_INPUT,
    titleKey: 'macros.categories.text_input',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.TEXT_INPUT,
      label: 'Send Text',
      params: { text: '' },
      delayMs: 250,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
    titleKey: 'macros.categories.media_control',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.MEDIA_CONTROL,
      label: 'Play / Pause',
      params: { command: MACRO_ALLOWED_MEDIA_ACTIONS[2] },
      delayMs: 200,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.SCROLL,
    titleKey: 'macros.categories.scroll',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.SCROLL,
      label: 'Scroll Down',
      params: { command: MOUSE_COMMAND_TYPES.SCROLL, deltaX: 0, deltaY: -120 },
      delayMs: 200,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
    titleKey: 'macros.categories.launch_app',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.LAUNCH_APP,
      label: 'Launch File Explorer',
      params: { appId: 'explorer', appName: 'File Explorer' },
      delayMs: 400,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.PRESENTATION_NAV,
    titleKey: 'macros.categories.presentation_nav',
    requiresPcConnection: true,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.PRESENTATION_NAV,
      label: 'Next Slide',
      params: { command: MACRO_ALLOWED_PRESENTATION_ACTIONS[1] },
      delayMs: 300,
      enabled: true,
    }),
  },
  {
    category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
    titleKey: 'macros.categories.app_navigate',
    requiresPcConnection: false,
    createDefaultAction: (id) => ({
      id,
      category: MACRO_ACTION_CATEGORIES.APP_NAVIGATE,
      label: 'Open Touchpad',
      params: { route: MACRO_ALLOWED_NAV_ROUTES[1] },
      delayMs: 0,
      enabled: true,
    }),
  },
]);

export function isRemoteMacroAction(action) {
  return Boolean(action && action.category !== MACRO_ACTION_CATEGORIES.APP_NAVIGATE);
}

export function buildRemoteCommandFromMacroAction(action) {
  const parsed = validateMacroAction(action);
  if (!parsed.success) {
    return {
      ok: false,
      code: MACRO_ERROR_CODES.UNSUPPORTED_ACTION,
      messageKey: 'macros.errors.unsupportedAction',
    };
  }

  const valid = parsed.data;
  switch (valid.category) {
    case MACRO_ACTION_CATEGORIES.MOUSE_CLICK: {
      const cmdType = valid.params.command;
      if (!MACRO_ALLOWED_MOUSE_CLICKS.includes(cmdType)) {
        return { ok: false, code: MACRO_ERROR_CODES.UNSUPPORTED_ACTION, messageKey: 'macros.errors.unsupportedAction' };
      }
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: cmdType,
          payload:
            cmdType === MOUSE_COMMAND_TYPES.CLICK || cmdType === MOUSE_COMMAND_TYPES.DOUBLE_CLICK
              ? { button: 'left' }
              : {},
        },
      };
    }

    case MACRO_ACTION_CATEGORIES.KEYBOARD_SHORTCUT:
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: KEYBOARD_COMMAND_TYPES.SHORTCUT,
          payload: { shortcutId: valid.params.shortcutId },
        },
      };

    case MACRO_ACTION_CATEGORIES.TEXT_INPUT:
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: KEYBOARD_COMMAND_TYPES.TEXT,
          payload: { text: valid.params.text },
        },
      };

    case MACRO_ACTION_CATEGORIES.MEDIA_CONTROL:
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: valid.params.command,
          payload: {},
        },
      };

    case MACRO_ACTION_CATEGORIES.SCROLL:
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: MOUSE_COMMAND_TYPES.SCROLL,
          payload: {
            deltaX: Number(valid.params.deltaX || 0),
            deltaY: Number(valid.params.deltaY || 0),
          },
        },
      };

    case MACRO_ACTION_CATEGORIES.LAUNCH_APP:
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: LAUNCHER_COMMAND_TYPES.LAUNCH,
          payload: { appId: valid.params.appId },
        },
      };

    case MACRO_ACTION_CATEGORIES.PRESENTATION_NAV:
      return {
        ok: true,
        isLocalNavigation: false,
        command: {
          version: PROTOCOL_VERSION,
          type: valid.params.command,
          payload: {},
        },
      };

    case MACRO_ACTION_CATEGORIES.APP_NAVIGATE:
      return {
        ok: true,
        isLocalNavigation: true,
        route: valid.params.route,
      };

    default:
      return {
        ok: false,
        code: MACRO_ERROR_CODES.UNSUPPORTED_ACTION,
        messageKey: 'macros.errors.unsupportedAction',
      };
  }
}

export function createMacroActionRegistry() {
  async function executeStep({ action, connectionManager, onNavigate }) {
    const built = buildRemoteCommandFromMacroAction(action);
    if (!built.ok) {
      return built;
    }

    if (built.isLocalNavigation) {
      if (typeof onNavigate === 'function') {
        await onNavigate(built.route);
      }
      return { ok: true, navigatedTo: built.route };
    }

    if (!connectionManager || typeof connectionManager.sendCommand !== 'function') {
      return {
        ok: false,
        code: MACRO_ERROR_CODES.NOT_CONNECTED,
        messageKey: 'macros.errors.notConnected',
      };
    }

    const res = await connectionManager.sendCommand(built.command);
    if (!res?.ok) {
      return {
        ok: false,
        code: res?.code || MACRO_ERROR_CODES.STEP_FAILED,
        messageKey: res?.messageKey || 'macros.errors.stepFailed',
        message: res?.message || null,
      };
    }

    return res;
  }

  return {
    categories: ACTION_CATEGORY_METADATA,
    isRemoteAction: isRemoteMacroAction,
    isSensitiveAction: isMacroActionSensitive,
    buildCommand: buildRemoteCommandFromMacroAction,
    executeStep,
  };
}

export const defaultMacroActionRegistry = createMacroActionRegistry();
