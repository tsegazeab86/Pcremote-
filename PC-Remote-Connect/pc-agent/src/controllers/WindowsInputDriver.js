import koffi from 'koffi';
import { ERROR_CODES } from '@pc-remote-connect/shared';

export const INPUT_MOUSE = 0;
export const INPUT_KEYBOARD = 1;

export const MOUSEEVENTF_MOVE = 0x0001;
export const MOUSEEVENTF_LEFTDOWN = 0x0002;
export const MOUSEEVENTF_LEFTUP = 0x0004;
export const MOUSEEVENTF_RIGHTDOWN = 0x0008;
export const MOUSEEVENTF_RIGHTUP = 0x0010;
export const MOUSEEVENTF_MIDDLEDOWN = 0x0020;
export const MOUSEEVENTF_MIDDLEUP = 0x0040;
export const MOUSEEVENTF_WHEEL = 0x0800;
export const MOUSEEVENTF_HWHEEL = 0x1000;

export const KEYEVENTF_EXTENDEDKEY = 0x0001;
export const KEYEVENTF_KEYUP = 0x0002;
export const KEYEVENTF_UNICODE = 0x0004;

export const EXTENDED_VKS = new Set([
  0x21, // VK_PRIOR (Page Up)
  0x22, // VK_NEXT (Page Down)
  0x23, // VK_END
  0x24, // VK_HOME
  0x25, // VK_LEFT
  0x26, // VK_UP
  0x27, // VK_RIGHT
  0x28, // VK_DOWN
  0x2e, // VK_DELETE
  0x5b, // VK_LWIN
]);

export const KEY_TO_VK = Object.freeze({
  ctrl: 0x11,
  alt: 0x12,
  shift: 0x10,
  win: 0x5b,
  enter: 0x0d,
  escape: 0x1b,
  backspace: 0x08,
  tab: 0x09,
  space: 0x20,
  delete: 0x2e,
  home: 0x24,
  end: 0x23,
  pageUp: 0x21,
  pageDown: 0x22,
  arrowLeft: 0x25,
  arrowUp: 0x26,
  arrowRight: 0x27,
  arrowDown: 0x28,
  f1: 0x70,
  f2: 0x71,
  f3: 0x72,
  f4: 0x73,
  f5: 0x74,
  f6: 0x75,
  f7: 0x76,
  f8: 0x77,
  f9: 0x78,
  f10: 0x79,
  f11: 0x7a,
  f12: 0x7b,
  // Media & Volume virtual keys
  mediaNext: 0xb0,
  mediaPrevious: 0xb1,
  mediaStop: 0xb2,
  mediaPlayPause: 0xb3,
  volumeMute: 0xad,
  volumeDown: 0xae,
  volumeUp: 0xaf,
});

let cachedWin32 = null;

function loadWin32Bindings() {
  if (cachedWin32) return cachedWin32;

  const MOUSEINPUT = koffi.struct('PCR_MOUSEINPUT', {
    dx: 'int32',
    dy: 'int32',
    mouseData: 'uint32',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr',
  });

  const KEYBDINPUT = koffi.struct('PCR_KEYBDINPUT', {
    wVk: 'uint16',
    wScan: 'uint16',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr',
  });

  const HARDWAREINPUT = koffi.struct('PCR_HARDWAREINPUT', {
    uMsg: 'uint32',
    wParamL: 'uint16',
    wParamH: 'uint16',
  });

  const INPUT_UNION = koffi.union('PCR_INPUT_UNION', {
    mi: MOUSEINPUT,
    ki: KEYBDINPUT,
    hi: HARDWAREINPUT,
  });

  const INPUT = koffi.struct('PCR_INPUT', {
    type: 'uint32',
    u: INPUT_UNION,
  });

  const user32 = koffi.load('user32.dll');
  const SendInput = user32.func('uint32 __stdcall SendInput(uint32 cInputs, PCR_INPUT *pInputs, int cbSize)');

  cachedWin32 = {
    inputSize: koffi.sizeof(INPUT),
    SendInput,
  };
  return cachedWin32;
}

export function makeMouseInput(dwFlags, { dx = 0, dy = 0, mouseData = 0 } = {}) {
  return {
    type: INPUT_MOUSE,
    u: {
      mi: {
        dx: Math.trunc(dx),
        dy: Math.trunc(dy),
        mouseData: mouseData >>> 0,
        dwFlags,
        time: 0,
        dwExtraInfo: 0,
      },
    },
  };
}

export function makeKeyVkInput(wVk, isKeyUp = false) {
  let dwFlags = isKeyUp ? KEYEVENTF_KEYUP : 0;
  if (EXTENDED_VKS.has(wVk)) {
    dwFlags |= KEYEVENTF_EXTENDEDKEY;
  }
  return {
    type: INPUT_KEYBOARD,
    u: {
      ki: {
        wVk,
        wScan: 0,
        dwFlags,
        time: 0,
        dwExtraInfo: 0,
      },
    },
  };
}

export function makeUnicodeCharInputs(charCode) {
  return [
    {
      type: INPUT_KEYBOARD,
      u: {
        ki: {
          wVk: 0,
          wScan: charCode,
          dwFlags: KEYEVENTF_UNICODE,
          time: 0,
          dwExtraInfo: 0,
        },
      },
    },
    {
      type: INPUT_KEYBOARD,
      u: {
        ki: {
          wVk: 0,
          wScan: charCode,
          dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
          time: 0,
          dwExtraInfo: 0,
        },
      },
    },
  ];
}

/**
 * Direct Win32 user32.dll SendInput driver using koffi FFI.
 * Zero shell or PowerShell execution. Reports unsupported honestly on non-Windows OS.
 */
export function createWindowsInputDriver(options = {}) {
  const platform = options.platform || process.platform;
  const customSend = options.sendInputs || null;

  function isSupported() {
    return platform === 'win32' || typeof customSend === 'function';
  }

  function dispatchInputs(inputs) {
    if (!Array.isArray(inputs) || inputs.length === 0) {
      return { ok: true, sent: 0 };
    }

    if (typeof customSend === 'function') {
      const sent = customSend(inputs);
      return sent > 0
        ? { ok: true, sent }
        : {
            ok: false,
            code: ERROR_CODES.UNKNOWN_ERROR,
            message: 'Input driver rejected simulated input batch.',
          };
    }

    if (platform !== 'win32') {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: `Windows input injection unavailable on host platform "${platform}". Run PC Agent on Windows 10/11.`,
      };
    }

    try {
      const { SendInput, inputSize } = loadWin32Bindings();
      const sent = SendInput(inputs.length, inputs, inputSize);
      if (sent === 0) {
        return {
          ok: false,
          code: ERROR_CODES.PERMISSION_DENIED,
          message: 'Windows SendInput returned 0 (desktop input may be blocked by UIPI/UAC prompt).',
        };
      }
      return { ok: true, sent };
    } catch (error) {
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        message: error instanceof Error ? error.message : 'Win32 input dispatch failed',
      };
    }
  }

  return {
    isSupported,
    dispatchInputs,
  };
}
