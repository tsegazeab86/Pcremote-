import koffi from 'koffi';
import { ERROR_CODES, POWER_COMMAND_TYPES } from '@pc-remote-connect/shared';
import { recordSecurityEvent } from '../utils/logger.js';

const EWX_SHUTDOWN = 0x00000001;
const EWX_REBOOT = 0x00000002;
const EWX_POWEROFF = 0x00000008;
const TOKEN_ADJUST_PRIVILEGES = 0x0020;
const TOKEN_QUERY = 0x0008;
const SE_PRIVILEGE_ENABLED = 0x00000002;
const SHTDN_REASON_MAJOR_OTHER = 0x00000000;

let cachedPowerWin32 = null;

function loadPowerWin32() {
  if (cachedPowerWin32) return cachedPowerWin32;

  const user32 = koffi.load('user32.dll');
  const powrprof = koffi.load('powrprof.dll');
  const advapi32 = koffi.load('advapi32.dll');
  const kernel32 = koffi.load('kernel32.dll');

  const LUID = koffi.struct('PCR_LUID', {
    LowPart: 'uint32',
    HighPart: 'int32',
  });
  const LUID_AND_ATTRIBUTES = koffi.struct('PCR_LUID_AND_ATTRIBUTES', {
    Luid: LUID,
    Attributes: 'uint32',
  });
  const TOKEN_PRIVILEGES = koffi.struct('PCR_TOKEN_PRIVILEGES', {
    PrivilegeCount: 'uint32',
    Privileges: koffi.array(LUID_AND_ATTRIBUTES, 1),
  });

  const LockWorkStation = user32.func('bool __stdcall LockWorkStation()');
  const ExitWindowsEx = user32.func('bool __stdcall ExitWindowsEx(uint32 uFlags, uint32 dwReason)');
  const SetSuspendState = powrprof.func(
    'uint8 __stdcall SetSuspendState(uint8 Hibernate, uint8 ForceCritical, uint8 DisableWakeEvent)'
  );
  const GetCurrentProcess = kernel32.func('uintptr __stdcall GetCurrentProcess()');
  const CloseHandle = kernel32.func('bool __stdcall CloseHandle(uintptr hObject)');
  const OpenProcessToken = advapi32.func(
    'bool __stdcall OpenProcessToken(uintptr ProcessHandle, uint32 DesiredAccess, _Out_ uintptr *TokenHandle)'
  );
  const LookupPrivilegeValueW = advapi32.func(
    'bool __stdcall LookupPrivilegeValueW(str16 lpSystemName, str16 lpName, _Out_ PCR_LUID *lpLuid)'
  );
  const AdjustTokenPrivileges = advapi32.func(
    'bool __stdcall AdjustTokenPrivileges(uintptr TokenHandle, bool DisableAllPrivileges, PCR_TOKEN_PRIVILEGES *NewState, uint32 BufferLength, uintptr PreviousState, uintptr ReturnLength)'
  );

  cachedPowerWin32 = {
    LockWorkStation,
    ExitWindowsEx,
    SetSuspendState,
    GetCurrentProcess,
    CloseHandle,
    OpenProcessToken,
    LookupPrivilegeValueW,
    AdjustTokenPrivileges,
  };
  return cachedPowerWin32;
}

function enableShutdownPrivilege(win) {
  const tokenOut = [0];
  if (!win.OpenProcessToken(win.GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, tokenOut)) {
    return false;
  }
  const hToken = tokenOut[0];
  try {
    const luidOut = {};
    if (!win.LookupPrivilegeValueW(null, 'SeShutdownPrivilege', luidOut)) {
      return false;
    }
    const tp = {
      PrivilegeCount: 1,
      Privileges: [{ Luid: luidOut, Attributes: SE_PRIVILEGE_ENABLED }],
    };
    return Boolean(win.AdjustTokenPrivileges(hToken, false, tp, 0, 0, 0));
  } finally {
    win.CloseHandle(hToken);
  }
}

export function createWindowsPowerDriver(options = {}) {
  const platform = options.platform || process.platform;
  const customDriver = options.powerDriver || null;

  function isSupported() {
    if (customDriver) return Boolean(customDriver.isSupported?.() ?? true);
    return platform === 'win32';
  }

  function executePowerAction(actionType) {
    if (customDriver) {
      return customDriver.executePowerAction(actionType);
    }

    if (platform !== 'win32') {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: `Windows power actions unavailable on host platform "${platform}". Run PC Agent on Windows 10/11.`,
      };
    }

    try {
      const win = loadPowerWin32();
      switch (actionType) {
        case POWER_COMMAND_TYPES.LOCK: {
          const locked = win.LockWorkStation();
          return locked
            ? { ok: true, message: 'Workstation locked.' }
            : {
                ok: false,
                code: ERROR_CODES.PERMISSION_DENIED,
                message: 'Windows LockWorkStation failed.',
              };
        }

        case POWER_COMMAND_TYPES.SLEEP: {
          const slept = win.SetSuspendState(0, 0, 0);
          return slept
            ? { ok: true, message: 'Entering sleep state.' }
            : {
                ok: false,
                code: ERROR_CODES.PERMISSION_DENIED,
                message: 'Windows SetSuspendState failed (sleep may be disabled by policy).',
              };
        }

        case POWER_COMMAND_TYPES.RESTART: {
          enableShutdownPrivilege(win);
          const ok = win.ExitWindowsEx(EWX_REBOOT, SHTDN_REASON_MAJOR_OTHER);
          return ok
            ? { ok: true, message: 'Windows restart initiated.' }
            : {
                ok: false,
                code: ERROR_CODES.PERMISSION_DENIED,
                message: 'Windows ExitWindowsEx(EWX_REBOOT) failed.',
              };
        }

        case POWER_COMMAND_TYPES.SHUTDOWN: {
          enableShutdownPrivilege(win);
          const ok = win.ExitWindowsEx(EWX_SHUTDOWN | EWX_POWEROFF, SHTDN_REASON_MAJOR_OTHER);
          return ok
            ? { ok: true, message: 'Windows shutdown initiated.' }
            : {
                ok: false,
                code: ERROR_CODES.PERMISSION_DENIED,
                message: 'Windows ExitWindowsEx(EWX_SHUTDOWN) failed.',
              };
        }

        default:
          return {
            ok: false,
            code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
            message: `Unsupported power action: ${actionType}`,
          };
      }
    } catch (error) {
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        message: error instanceof Error ? error.message : 'Win32 power call failed.',
      };
    }
  }

  return {
    isSupported,
    executePowerAction,
  };
}

/**
 * Windows Power Management controller using explicit Win32 FFI calls only.
 * Enforces active authenticated session, explicit confirmation (`confirmed === true`), and security audit logging.
 */
export class PowerController {
  constructor(powerDriver) {
    this.driver = powerDriver || createWindowsPowerDriver();
  }

  execute(command, session) {
    if (!session || session.revoked) {
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Authenticated session required for PC power actions.',
      };
    }

    if (command?.payload?.confirmed !== true) {
      recordSecurityEvent({
        level: 'warn',
        type: 'POWER_ACTION_UNCONFIRMED',
        message: `Blocked unconfirmed power action (${command?.type})`,
        meta: { deviceId: session.deviceId, sessionId: session.sessionId },
      });
      return {
        ok: false,
        code: ERROR_CODES.CONFIRMATION_REQUIRED,
        message: 'Power actions require explicit confirmation.',
      };
    }

    const res = this.driver.executePowerAction(command.type);
    recordSecurityEvent({
      level: res.ok ? 'warn' : 'error',
      type: res.ok ? 'POWER_ACTION_EXECUTED' : 'POWER_ACTION_FAILED',
      message: `Power action ${command.type}: ${res.ok ? 'succeeded' : res.message}`,
      meta: { deviceId: session.deviceId, sessionId: session.sessionId },
    });
    return res;
  }
}
