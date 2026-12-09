import koffi from 'koffi';
import {
  CLIPBOARD_COMMAND_TYPES,
  ERROR_CODES,
  MAX_CLIPBOARD_TEXT_LENGTH,
} from '@pc-remote-connect/shared';

const CF_UNICODETEXT = 13;
const GMEM_MOVEABLE = 0x0002;

let cachedClipboardWin32 = null;

function loadClipboardWin32() {
  if (cachedClipboardWin32) return cachedClipboardWin32;

  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');

  const OpenClipboard = user32.func('bool __stdcall OpenClipboard(uintptr hWndNewOwner)');
  const CloseClipboard = user32.func('bool __stdcall CloseClipboard()');
  const EmptyClipboard = user32.func('bool __stdcall EmptyClipboard()');
  const IsClipboardFormatAvailable = user32.func('bool __stdcall IsClipboardFormatAvailable(uint32 format)');
  const GetClipboardData = user32.func('uintptr __stdcall GetClipboardData(uint32 uFormat)');
  const SetClipboardData = user32.func('uintptr __stdcall SetClipboardData(uint32 uFormat, uintptr hMem)');

  const GlobalAlloc = kernel32.func('uintptr __stdcall GlobalAlloc(uint32 uFlags, size_t dwBytes)');
  const GlobalLock = kernel32.func('uintptr __stdcall GlobalLock(uintptr hMem)');
  const GlobalUnlock = kernel32.func('bool __stdcall GlobalUnlock(uintptr hMem)');
  const GlobalFree = kernel32.func('uintptr __stdcall GlobalFree(uintptr hMem)');
  const GlobalSize = kernel32.func('size_t __stdcall GlobalSize(uintptr hMem)');
  const RtlMoveMemoryWrite = kernel32.func('void __stdcall RtlMoveMemory(uintptr dest, const uint8 *src, size_t length)');
  const RtlMoveMemoryRead = kernel32.func('void __stdcall RtlMoveMemory(uint8 *dest, uintptr src, size_t length)');

  cachedClipboardWin32 = {
    OpenClipboard,
    CloseClipboard,
    EmptyClipboard,
    IsClipboardFormatAvailable,
    GetClipboardData,
    SetClipboardData,
    GlobalAlloc,
    GlobalLock,
    GlobalUnlock,
    GlobalFree,
    GlobalSize,
    RtlMoveMemoryWrite,
    RtlMoveMemoryRead,
  };
  return cachedClipboardWin32;
}

export function createWindowsClipboardDriver(options = {}) {
  const platform = options.platform || process.platform;
  const customDriver = options.clipboardDriver || null;

  function isSupported() {
    if (customDriver) return Boolean(customDriver.isSupported?.() ?? true);
    return platform === 'win32';
  }

  function getText() {
    if (customDriver) {
      return customDriver.getText();
    }
    if (platform !== 'win32') {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: `Clipboard synchronization is unavailable on host platform "${platform}". Run PC Agent on Windows 10/11.`,
      };
    }

    const win = loadClipboardWin32();
    if (!win.OpenClipboard(0)) {
      return {
        ok: false,
        code: ERROR_CODES.PERMISSION_DENIED,
        message: 'Windows clipboard is currently locked by another application.',
      };
    }

    try {
      if (!win.IsClipboardFormatAvailable(CF_UNICODETEXT)) {
        return { ok: true, text: '', truncated: false };
      }
      const handle = win.GetClipboardData(CF_UNICODETEXT);
      if (!handle) {
        return { ok: true, text: '', truncated: false };
      }
      const byteSize = Math.min(Number(win.GlobalSize(handle)) || 0, (MAX_CLIPBOARD_TEXT_LENGTH + 2) * 2);
      if (byteSize <= 0) {
        return { ok: true, text: '', truncated: false };
      }
      const ptr = win.GlobalLock(handle);
      if (!ptr) {
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: 'Failed to lock Windows clipboard memory.',
        };
      }
      try {
        const buf = Buffer.alloc(byteSize);
        win.RtlMoveMemoryRead(buf, ptr, byteSize);
        const decoded = buf.toString('utf16le');
        const nullIdx = decoded.indexOf('\0');
        const fullText = nullIdx >= 0 ? decoded.slice(0, nullIdx) : decoded;
        const truncated = fullText.length > MAX_CLIPBOARD_TEXT_LENGTH;
        const text = truncated ? fullText.slice(0, MAX_CLIPBOARD_TEXT_LENGTH) : fullText;
        return { ok: true, text, truncated };
      } finally {
        win.GlobalUnlock(handle);
      }
    } catch (error) {
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        message: error instanceof Error ? error.message : 'Failed reading Windows clipboard.',
      };
    } finally {
      win.CloseClipboard();
    }
  }

  function setText(text) {
    if (customDriver) {
      return customDriver.setText(text);
    }
    if (platform !== 'win32') {
      return {
        ok: false,
        code: ERROR_CODES.TRANSPORT_UNAVAILABLE,
        message: `Clipboard synchronization is unavailable on host platform "${platform}". Run PC Agent on Windows 10/11.`,
      };
    }

    const safeText = String(text ?? '').slice(0, MAX_CLIPBOARD_TEXT_LENGTH);
    const utf16 = Buffer.from(`${safeText}\0`, 'utf16le');
    const win = loadClipboardWin32();

    if (!win.OpenClipboard(0)) {
      return {
        ok: false,
        code: ERROR_CODES.PERMISSION_DENIED,
        message: 'Windows clipboard is currently locked by another application.',
      };
    }

    let hMem = 0;
    try {
      win.EmptyClipboard();
      hMem = win.GlobalAlloc(GMEM_MOVEABLE, utf16.byteLength);
      if (!hMem) {
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: 'Failed to allocate Windows clipboard memory.',
        };
      }
      const ptr = win.GlobalLock(hMem);
      if (!ptr) {
        win.GlobalFree(hMem);
        hMem = 0;
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: 'Failed to lock allocated clipboard buffer.',
        };
      }
      win.RtlMoveMemoryWrite(ptr, utf16, utf16.byteLength);
      win.GlobalUnlock(hMem);

      const placed = win.SetClipboardData(CF_UNICODETEXT, hMem);
      if (!placed) {
        win.GlobalFree(hMem);
        hMem = 0;
        return {
          ok: false,
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: 'Windows SetClipboardData returned NULL.',
        };
      }
      // Ownership transferred to Windows upon successful SetClipboardData
      hMem = 0;
      return { ok: true, length: safeText.length };
    } catch (error) {
      if (hMem) {
        try {
          win.GlobalFree(hMem);
        } catch {
          // Ignore cleanup failure
        }
      }
      return {
        ok: false,
        code: ERROR_CODES.UNKNOWN_ERROR,
        message: error instanceof Error ? error.message : 'Failed writing Windows clipboard.',
      };
    } finally {
      win.CloseClipboard();
    }
  }

  return {
    isSupported,
    getText,
    setText,
  };
}

/**
 * Explicit manual clipboard synchronization controller.
 * Never polls in the background and never stores clipboard history.
 */
export class ClipboardController {
  constructor(clipboardDriver) {
    this.driver = clipboardDriver || createWindowsClipboardDriver();
  }

  execute(command) {
    const { type, payload = {} } = command;

    if (type === CLIPBOARD_COMMAND_TYPES.GET) {
      const res = this.driver.getText();
      if (!res.ok) return res;
      return {
        ok: true,
        clipboardData: {
          text: res.text,
          truncated: Boolean(res.truncated),
          syncedAt: new Date().toISOString(),
        },
      };
    }

    if (type === CLIPBOARD_COMMAND_TYPES.SET) {
      if (typeof payload.text !== 'string' || payload.text.length > MAX_CLIPBOARD_TEXT_LENGTH) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
          message: 'Clipboard text exceeds maximum allowed length.',
        };
      }
      const res = this.driver.setText(payload.text);
      if (!res.ok) return res;
      return {
        ok: true,
        clipboardData: {
          syncedAt: new Date().toISOString(),
          length: payload.text.length,
        },
      };
    }

    return {
      ok: false,
      code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
      message: `Unsupported clipboard command: ${type}`,
    };
  }
}
