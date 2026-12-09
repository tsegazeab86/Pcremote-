import {
  LAUNCHER_COMMAND_TYPES,
  PROTOCOL_VERSION,
  validateExecutableShortcutPath,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';

export function createLauncherService(connectionManager = defaultConnectionManager) {
  async function listApps() {
    const res = await connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.LIST,
      payload: {},
    });
    if (!res.ok) return res;
    return {
      ok: true,
      apps: res.appList || [],
    };
  }

  async function launchApp(appId) {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.LAUNCH,
      payload: { appId },
    });
  }

  async function addShortcut({ name, executablePath, confirmExplicit = false }) {
    const pathCheck = validateExecutableShortcutPath(executablePath);
    if (!pathCheck.ok) {
      return {
        ok: false,
        reason: pathCheck.reason,
        messageKey: 'launcher.errors.invalidShortcutPath',
      };
    }
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT,
      payload: {
        name: String(name || '').trim(),
        executablePath: pathCheck.normalizedPath,
        confirmExplicit: Boolean(confirmExplicit),
      },
    });
  }

  async function removeShortcut(appId) {
    return connectionManager.sendCommand({
      version: PROTOCOL_VERSION,
      type: LAUNCHER_COMMAND_TYPES.REMOVE_SHORTCUT,
      payload: { appId },
    });
  }

  return {
    listApps,
    launchApp,
    addShortcut,
    removeShortcut,
    validateShortcutPath: validateExecutableShortcutPath,
  };
}

export const defaultLauncherService = createLauncherService();
