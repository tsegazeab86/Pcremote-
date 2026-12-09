import koffi from 'koffi';
import {
  ERROR_CODES,
  SCREEN_MAX_DIMENSION,
  SCREEN_MIN_DIMENSION,
  computeScaledDimensions,
} from '@pc-remote-connect/shared';

const SM_CXSCREEN = 0;
const SM_CYSCREEN = 1;
const SRCCOPY = 0x00cc0020;
const CAPTUREBLT = 0x40000000;
const HALFTONE = 4;
const BI_RGB = 0;
const DIB_RGB_COLORS = 0;
const CCHDEVICENAME = 32;

let cachedWin32Gdi = null;

function loadWin32GdiBindings() {
  if (cachedWin32Gdi) return cachedWin32Gdi;

  const RECT = koffi.struct('PCR_RECT', {
    left: 'int32',
    top: 'int32',
    right: 'int32',
    bottom: 'int32',
  });

  const MONITORINFOEXW = koffi.struct('PCR_MONITORINFOEXW', {
    cbSize: 'uint32',
    rcMonitor: RECT,
    rcWork: RECT,
    dwFlags: 'uint32',
    szDevice: koffi.array('uint16', CCHDEVICENAME),
  });

  const BITMAPINFOHEADER = koffi.struct('PCR_BITMAPINFOHEADER', {
    biSize: 'uint32',
    biWidth: 'int32',
    biHeight: 'int32',
    biPlanes: 'uint16',
    biBitCount: 'uint16',
    biCompression: 'uint32',
    biSizeImage: 'uint32',
    biXPelsPerMeter: 'int32',
    biYPelsPerMeter: 'int32',
    biClrUsed: 'uint32',
    biClrImportant: 'uint32',
  });

  const EnumMonitorsProc = koffi.proto('int __stdcall PCR_MONITORENUMPROC(uintptr hMonitor, uintptr hdcMonitor, PCR_RECT *lprcMonitor, uintptr dwData)');

  const user32 = koffi.load('user32.dll');
  const gdi32 = koffi.load('gdi32.dll');

  const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int nIndex)');
  const GetDC = user32.func('uintptr __stdcall GetDC(uintptr hWnd)');
  const ReleaseDC = user32.func('int __stdcall ReleaseDC(uintptr hWnd, uintptr hDC)');
  const EnumDisplayMonitors = user32.func('int __stdcall EnumDisplayMonitors(uintptr hdc, uintptr lprcClip, PCR_MONITORENUMPROC *lpfnEnum, uintptr dwData)');
  const GetMonitorInfoW = user32.func('int __stdcall GetMonitorInfoW(uintptr hMonitor, _Inout_ PCR_MONITORINFOEXW *lpmi)');

  const CreateCompatibleDC = gdi32.func('uintptr __stdcall CreateCompatibleDC(uintptr hdc)');
  const DeleteDC = gdi32.func('int __stdcall DeleteDC(uintptr hdc)');
  const CreateCompatibleBitmap = gdi32.func('uintptr __stdcall CreateCompatibleBitmap(uintptr hdc, int cx, int cy)');
  const SelectObject = gdi32.func('uintptr __stdcall SelectObject(uintptr hdc, uintptr h)');
  const DeleteObject = gdi32.func('int __stdcall DeleteObject(uintptr ho)');
  const SetStretchBltMode = gdi32.func('int __stdcall SetStretchBltMode(uintptr hdc, int mode)');
  const StretchBlt = gdi32.func('int __stdcall StretchBlt(uintptr hdcDest, int xDest, int yDest, int wDest, int hDest, uintptr hdcSrc, int xSrc, int ySrc, int wSrc, int hSrc, uint32 rop)');
  const GetDIBits = gdi32.func('int __stdcall GetDIBits(uintptr hdc, uintptr hbm, uint32 start, uint32 cLines, _Out_ uint8 *lpvBits, _Inout_ PCR_BITMAPINFOHEADER *lpbmi, uint32 usage)');

  cachedWin32Gdi = {
    MONITORINFOEXW_SIZE: koffi.sizeof(MONITORINFOEXW),
    BITMAPINFOHEADER_SIZE: koffi.sizeof(BITMAPINFOHEADER),
    EnumMonitorsProc,
    GetSystemMetrics,
    GetDC,
    ReleaseDC,
    EnumDisplayMonitors,
    GetMonitorInfoW,
    CreateCompatibleDC,
    DeleteDC,
    CreateCompatibleBitmap,
    SelectObject,
    DeleteObject,
    SetStretchBltMode,
    StretchBlt,
    GetDIBits,
  };
  return cachedWin32Gdi;
}

function decodeUtf16CharCodes(arr) {
  if (!Array.isArray(arr)) return 'Display';
  const chars = [];
  for (const code of arr) {
    if (!code) break;
    chars.push(String.fromCharCode(code));
  }
  return chars.join('').replace(/^\\\\\.\\/, '') || 'Display';
}

/**
 * Windows Desktop Capture Service using Win32 GDI StretchBlt + GetDIBits via koffi (no shell/temp files).
 * Supports display enumeration, multi-monitor selection, resolution change tracking, and injectable test driver.
 */
export class ScreenCaptureService {
  constructor(options = {}) {
    this.platform = options.platform || process.platform;
    this.customDriver = options.captureDriver || null;
    this.reusableRgba = null;
    this.cachedDisplays = [];
  }

  getCapabilities() {
    if (this.customDriver) {
      return {
        supported:
          typeof this.customDriver.isSupported === 'function'
            ? this.customDriver.isSupported()
            : true,
        reason: this.customDriver.unavailableReason || null,
      };
    }

    if (this.platform !== 'win32') {
      return {
        supported: false,
        reason: `Windows desktop screen capture unavailable on "${this.platform}". Run PC Agent on Windows 10/11.`,
      };
    }

    try {
      loadWin32GdiBindings();
      return { supported: true, reason: null };
    } catch (err) {
      return {
        supported: false,
        reason: err instanceof Error ? err.message : 'Unable to initialize Windows GDI display APIs.',
      };
    }
  }

  listDisplays() {
    if (this.customDriver) {
      const list = this.customDriver.listDisplays?.() || [];
      this.cachedDisplays = list;
      return list;
    }

    if (this.platform !== 'win32') {
      return [];
    }

    const gdi = loadWin32GdiBindings();
    const displays = [];

    const callback = koffi.register((hMonitor) => {
      const info = {
        cbSize: gdi.MONITORINFOEXW_SIZE,
        rcMonitor: { left: 0, top: 0, right: 0, bottom: 0 },
        rcWork: { left: 0, top: 0, right: 0, bottom: 0 },
        dwFlags: 0,
        szDevice: new Array(CCHDEVICENAME).fill(0),
      };
      if (gdi.GetMonitorInfoW(hMonitor, info)) {
        const w = Math.max(SCREEN_MIN_DIMENSION, info.rcMonitor.right - info.rcMonitor.left);
        const h = Math.max(SCREEN_MIN_DIMENSION, info.rcMonitor.bottom - info.rcMonitor.top);
        const idx = displays.length;
        const label = decodeUtf16CharCodes(info.szDevice);
        displays.push({
          index: idx,
          id: `monitor-${idx}:${label}`,
          name: info.dwFlags & 1 ? `Primary (${label})` : `Display ${idx + 1} (${label})`,
          width: Math.min(SCREEN_MAX_DIMENSION, w),
          height: Math.min(SCREEN_MAX_DIMENSION, h),
          x: info.rcMonitor.left,
          y: info.rcMonitor.top,
          isPrimary: Boolean(info.dwFlags & 1),
        });
      }
      return 1;
    }, gdi.EnumMonitorsProc);

    try {
      gdi.EnumDisplayMonitors(0, 0, callback, 0);
    } finally {
      koffi.unregister(callback);
    }

    if (displays.length === 0) {
      const w = gdi.GetSystemMetrics(SM_CXSCREEN) || 1920;
      const h = gdi.GetSystemMetrics(SM_CYSCREEN) || 1080;
      displays.push({
        index: 0,
        id: 'monitor-0:PRIMARY',
        name: 'Primary Display',
        width: Math.min(SCREEN_MAX_DIMENSION, Math.max(SCREEN_MIN_DIMENSION, w)),
        height: Math.min(SCREEN_MAX_DIMENSION, Math.max(SCREEN_MIN_DIMENSION, h)),
        x: 0,
        y: 0,
        isPrimary: true,
      });
    }

    this.cachedDisplays = displays;
    return displays;
  }

  async captureFrame({ displayIndex = 0, maxWidth = 1280, maxHeight = 720 } = {}) {
    if (this.customDriver) {
      const res = await this.customDriver.captureFrame({ displayIndex, maxWidth, maxHeight });
      if (!res?.ok) return res;
      return res;
    }

    if (this.platform !== 'win32') {
      return {
        ok: false,
        code: ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
        message: 'Windows screen capture is only supported on Windows 10/11.',
      };
    }

    const displays = this.listDisplays();
    const target = displays[displayIndex] || displays[0];
    if (!target) {
      return {
        ok: false,
        code: ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
        message: 'No active Windows display detected.',
      };
    }

    const { width: dstW, height: dstH } = computeScaledDimensions(
      target.width,
      target.height,
      maxWidth,
      maxHeight
    );

    const gdi = loadWin32GdiBindings();
    const byteCount = dstW * dstH * 4;
    if (!this.reusableRgba || this.reusableRgba.length !== byteCount) {
      this.reusableRgba = Buffer.allocUnsafe(byteCount);
    }

    let desktopDC = 0;
    let memDC = 0;
    let bitmap = 0;
    let prevObj = 0;

    try {
      desktopDC = gdi.GetDC(0);
      if (!desktopDC) {
        return {
          ok: false,
          code: ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
          message: 'Unable to acquire Windows desktop DC (screen may be locked or on UAC prompt).',
        };
      }

      memDC = gdi.CreateCompatibleDC(desktopDC);
      bitmap = gdi.CreateCompatibleBitmap(desktopDC, dstW, dstH);
      if (!memDC || !bitmap) {
        return {
          ok: false,
          code: ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
          message: 'Failed to allocate Windows GDI capture surface.',
        };
      }

      prevObj = gdi.SelectObject(memDC, bitmap);
      gdi.SetStretchBltMode(memDC, HALFTONE);
      const bltOk = gdi.StretchBlt(
        memDC,
        0,
        0,
        dstW,
        dstH,
        desktopDC,
        target.x,
        target.y,
        target.width,
        target.height,
        SRCCOPY | CAPTUREBLT
      );
      if (!bltOk) {
        return {
          ok: false,
          code: ERROR_CODES.PERMISSION_DENIED,
          message: 'Windows blocked screen capture (secure desktop / UAC / lock screen active).',
        };
      }

      const bmi = {
        biSize: gdi.BITMAPINFOHEADER_SIZE,
        biWidth: dstW,
        biHeight: -dstH, // Top-down DIB
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB,
        biSizeImage: byteCount,
        biXPelsPerMeter: 0,
        biYPelsPerMeter: 0,
        biClrUsed: 0,
        biClrImportant: 0,
      };

      const scanLines = gdi.GetDIBits(memDC, bitmap, 0, dstH, this.reusableRgba, bmi, DIB_RGB_COLORS);
      if (!scanLines) {
        return {
          ok: false,
          code: ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE,
          message: 'GetDIBits failed reading screen pixels.',
        };
      }

      // Convert Windows BGRA in-place to RGBA (with opaque alpha) for encoder
      const buf = this.reusableRgba;
      for (let i = 0; i < byteCount; i += 4) {
        const b = buf[i];
        buf[i] = buf[i + 2];
        buf[i + 2] = b;
        buf[i + 3] = 255;
      }

      return {
        ok: true,
        displayIndex: target.index,
        sourceWidth: target.width,
        sourceHeight: target.height,
        width: dstW,
        height: dstH,
        channels: 4,
        rawRgba: Buffer.from(buf),
        capturedAtMs: Date.now(),
      };
    } finally {
      if (memDC && prevObj) {
        try {
          gdi.SelectObject(memDC, prevObj);
        } catch {
          // Ignore cleanup error
        }
      }
      if (bitmap) {
        try {
          gdi.DeleteObject(bitmap);
        } catch {
          // Ignore
        }
      }
      if (memDC) {
        try {
          gdi.DeleteDC(memDC);
        } catch {
          // Ignore
        }
      }
      if (desktopDC) {
        try {
          gdi.ReleaseDC(0, desktopDC);
        } catch {
          // Ignore
        }
      }
    }
  }

  releaseResources() {
    this.reusableRgba = null;
    this.cachedDisplays = [];
    if (typeof this.customDriver?.releaseResources === 'function') {
      this.customDriver.releaseResources();
    }
  }
}
