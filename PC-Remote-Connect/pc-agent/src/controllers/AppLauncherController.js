import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import koffi from 'koffi';
import {
  ERROR_CODES,
  LAUNCHER_COMMAND_TYPES,
  validateExecutableShortcutPath,
} from '@pc-remote-connect/shared';
import { recordSecurityEvent } from '../utils/logger.js';

const SW_SHOWNORMAL = 1;

const DEFAULT_ALLOWLIST_APPS = Object.freeze([
  {
    appId: 'notepad',
    name: 'Notepad',
    executablePath: 'C:\\Windows\\System32\\notepad.exe',
    category: 'utilities',
    isCustom: false,
  },
  {
    appId: 'calculator',
    name: 'Calculator',
    executablePath: 'C:\\Windows\\System32\\calc.exe',
    category: 'utilities',
    isCustom: false,
  },
  {
    appId: 'explorer',
    name: 'File Explorer',
    executablePath: 'C:\\Windows\\explorer.exe',
    category: 'system',
    isCustom: false,
  },
  {
    appId: 'mspaint',
    name: 'Paint',
    executablePath: 'C:\\Windows\\System32\\mspaint.exe',
    category: 'creative',
    isCustom: false,
  },
  {
    appId: 'taskmgr',
    name: 'Task Manager',
    executablePath: 'C:\\Windows\\System32\\Taskmgr.exe',
    category: 'system',
    isCustom: false,
  },
  {
    appId: 'msedge',
    name: 'Microsoft Edge',
    executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    category: 'browser',
    isCustom: false,
  },
  {
    appId: 'chrome',
    name: 'Google Chrome',
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    category: 'browser',
    isCustom: false,
  },
  {
    appId: 'firefox',
    name: 'Mozilla Firefox',
    executablePath: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
    category: 'browser',
    isCustom: false,
  },
]);

let cachedShell32 = null;

function loadWin32ShellExecute() {
  if (cachedShell32) return cachedShell32;
  const shell32 = koffi.load('shell32.dll');
  // Use UTF-16 string pointer parameters with explicit NUL termination; never invokes cmd.exe
  const ShellExecuteW = shell32.func(
    'uintptr __stdcall ShellExecuteW(uintptr hwnd, str16 lpOperation, str16 lpFile, str16 lpParameters, str16 lpDirectory, int32 nShowCmd)'
  );
  cachedShell32 = { ShellExecuteW };
  return cachedShell32;
}

export function createWindowsLauncherDriver(options = {}) {
  const platform = options.platform || process.platform;
  const customLauncher = options.launcherDriver || null;

  function isSupported() {
    if (customLauncher) return Boolean(customLauncher.isSupported?.() ?? true);
    return platform === 'win32';
  }

  function launchExecutable(executablePath) {
    const check = validateExecutableShortcutPath(executablePath);
    if (!check.ok) {
      return {
        ok: false,
        code: ERROR_CODES.APP_NOT_ALLOWLISTED,
        message: check.reason,
      };
    }

    if (customLauncher) {
      return customLauncher.launchExecutable(check.normalizedPath);
    }

    if (platform !== 'win32') {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: `Application launch requires Windows 10/11 (current host platform: "${platform}").`,
      };
    }

    if (!fs.existsSync(check.normalizedPath)) {
      return {
        ok: false,
        code: ERROR_CODES.FILE_NOT_FOUND,
        message: `Executable does not exist on Windows host: ${check.normalizedPath}`,
      };
    }

    try {
      const { ShellExecuteW } = loadWin32ShellExecute();
      const result = Number(
        ShellExecuteW(0, 'open', check.normalizedPath, null, null, SW_SHOWNORMAL)
      );
      // ShellExecuteW returns value > 32 on success
      if (result <= 32) {
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: `Windows ShellExecuteW failed with code ${result}.`,
        };
      }
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        message: error instanceof Error ? error.message : 'Failed to launch Windows application.',
      };
    }
  }

  return {
    isSupported,
    launchExecutable,
  };
}

/**
 * Strict allowlist PC Application Launcher backed by `<dataDir>/allowed-apps.json`.
 * Zero shell execution (`cmd.exe`, `powershell.exe`, `child_process`).
 */
export class AppLauncherController {
  constructor({ dataDir, launcherDriver } = {}) {
    this.dataDir = dataDir;
    this.storePath = path.join(dataDir, 'allowed-apps.json');
    this.driver = launcherDriver || createWindowsLauncherDriver();
    this.apps = [];
    this._loadOrSeed();
  }

  _loadOrSeed() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const candidates = [this.storePath, `${this.storePath}.bak`];
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const raw = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        const list = Array.isArray(raw?.apps) ? raw.apps : [];
        this.apps = list.filter((item) => {
          if (!item || typeof item.appId !== 'string' || typeof item.name !== 'string') return false;
          return validateExecutableShortcutPath(item.executablePath).ok;
        });
        if (candidate !== this.storePath) {
          this._persist();
        }
        return;
      } catch {
        // Fall through to backup or safe seed
      }
    }

    this.apps = DEFAULT_ALLOWLIST_APPS.map((entry) => ({ ...entry }));
    this._persist();
  }

  _persist() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const payload = JSON.stringify({ schemaVersion: 1, version: 1, apps: this.apps }, null, 2);
    const tmpPath = `${this.storePath}.tmp`;
    fs.writeFileSync(tmpPath, payload, 'utf8');
    fs.renameSync(tmpPath, this.storePath);

    try {
      const bakTmpPath = `${this.storePath}.bak.tmp`;
      fs.writeFileSync(bakTmpPath, payload, 'utf8');
      fs.renameSync(bakTmpPath, `${this.storePath}.bak`);
    } catch {
      // Non-fatal backup mirror update
    }
  }

  listApps() {
    return this.apps.map((entry) => ({
      appId: entry.appId,
      name: entry.name,
      executablePath: entry.executablePath,
      category: entry.category || 'custom',
      isCustom: Boolean(entry.isCustom),
    }));
  }

  execute(command, session) {
    const { type, payload = {} } = command;

    switch (type) {
      case LAUNCHER_COMMAND_TYPES.LIST:
        return {
          ok: true,
          appList: this.listApps(),
        };

      case LAUNCHER_COMMAND_TYPES.LAUNCH: {
        const entry = this.apps.find((a) => a.appId === payload.appId);
        if (!entry) {
          recordSecurityEvent({
            level: 'warn',
            type: 'LAUNCHER_REJECTED_UNLISTED',
            message: `Blocked launch of non-allowlisted appId "${payload.appId}"`,
            meta: { deviceId: session?.deviceId },
          });
          return {
            ok: false,
            code: ERROR_CODES.APP_NOT_ALLOWLISTED,
            message: `Application "${payload.appId}" is not in the PC Agent allowlist.`,
          };
        }

        const res = this.driver.launchExecutable(entry.executablePath);
        if (!res.ok) return res;

        recordSecurityEvent({
          level: 'info',
          type: 'APP_LAUNCHED',
          message: `Launched allowlisted application "${entry.name}"`,
          meta: { appId: entry.appId, deviceId: session?.deviceId },
        });
        return {
          ok: true,
          message: `Launched ${entry.name}`,
          appList: this.listApps(),
        };
      }

      case LAUNCHER_COMMAND_TYPES.ADD_SHORTCUT: {
        if (payload.confirmExplicit !== true) {
          return {
            ok: false,
            code: ERROR_CODES.CONFIRMATION_REQUIRED,
            message: 'Adding a custom executable shortcut requires explicit confirmation.',
          };
        }
        const pathCheck = validateExecutableShortcutPath(payload.executablePath);
        if (!pathCheck.ok) {
          return {
            ok: false,
            code: ERROR_CODES.APP_NOT_ALLOWLISTED,
            message: pathCheck.reason,
          };
        }
        const cleanName = String(payload.name || '').trim().slice(0, 64);
        const slug = cleanName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32);
        const appId = `${slug || 'custom'}-${crypto.randomBytes(3).toString('hex')}`;

        const entry = {
          appId,
          name: cleanName,
          executablePath: pathCheck.normalizedPath,
          category: 'custom',
          isCustom: true,
        };
        this.apps.push(entry);
        this._persist();

        recordSecurityEvent({
          level: 'info',
          type: 'LAUNCHER_SHORTCUT_ADDED',
          message: `Added custom shortcut "${entry.name}" (${entry.executablePath})`,
          meta: { appId: entry.appId, deviceId: session?.deviceId },
        });
        return {
          ok: true,
          appList: this.listApps(),
          message: `Added ${entry.name}`,
        };
      }

      case LAUNCHER_COMMAND_TYPES.REMOVE_SHORTCUT: {
        const idx = this.apps.findIndex((a) => a.appId === payload.appId);
        if (idx === -1) {
          return {
            ok: false,
            code: ERROR_CODES.APP_NOT_ALLOWLISTED,
            message: 'Application shortcut not found in allowlist.',
          };
        }
        const [removed] = this.apps.splice(idx, 1);
        this._persist();
        recordSecurityEvent({
          level: 'info',
          type: 'LAUNCHER_SHORTCUT_REMOVED',
          message: `Removed shortcut "${removed.name}"`,
          meta: { appId: removed.appId, deviceId: session?.deviceId },
        });
        return {
          ok: true,
          appList: this.listApps(),
          message: `Removed ${removed.name}`,
        };
      }

      default:
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          message: `Unsupported launcher command: ${type}`,
        };
    }
  }
}
