# Release Notes — PC Remote Connect v1.0.0

**Release Date:** `2026-12-08`  
**Version:** `1.0.0` (Android `versionCode: 1`, Protocol `1.0.0`)  
**Language Architecture:** 100% JavaScript ES6+ (`.js` / `.jsx`, zero TypeScript)

---

## What Is Included in v1.0.0

- **Complete Monorepo Architecture:** `@pc-remote-connect/shared`, `@pc-remote-connect/pc-agent`, and `pc-remote-connect-mobile`.
- **Dual Encrypted Transports:**
  - **Local Wi-Fi WebSocket (`ws`/`wss`)** with UDP LAN discovery, `/health` & `/discover` inspection endpoints, and per-session `X25519 + XSalsa20-Poly1305 AEAD`.
  - **Bluetooth Low Energy (`BLE GATT`)** with 6-byte binary framing/reassembly, 28 ms pointer coalescing, and identical X25519 identity + AEAD session encryption.
- **Home & Core Controllers:** Touchpad/Mouse, Smart Keyboard, Media & Volume Controller, Live View-Only Screen Preview (Win32 GDI + `sharp` JPEG/WebP binary `SCRN` frames + owner Privacy Monitor).
- **Stage 10 Controllers & Tools:** Voice Control (press-to-talk EN/AM), Sandboxed Wi-Fi File Transfer, Manual Clipboard Sync, Presentation Controller, Browser Controller, Allowlisted App Launcher, Virtual Gamepad (`WASD`/Arrows/ABXY), PC System Monitor, and Confirmed Power Actions.
- **Production Hardening (Stage 12):**
  - Synchronized `1.0.0` release metadata across root, `mobile`, `pc-agent`, `shared`, and `app.json` (`android.allowBackup: false`, `versionCode: 1`).
  - EAS Build profiles (`development`, `preview` `.apk`, `production` internal `.apk`, `play-store` `.aab`).
  - Hardened localhost Admin Control UI (`Host` + `Origin` validation, `X-Admin-CSRF`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`).
  - Added `.env.example` non-secret configuration templates, `install-pc-agent.bat` / `start-pc-agent.bat` Windows launchers, `scripts/check-syntax.js`, and reproducible `scripts/benchmark-stage12.mjs`.

---

## Verification & Known Advisory Summary

| Check | Outcome | Scope / Notes |
|---|---|---|
| JS-Only Check (`check-js-only.js`) | **Passed** | `0` `.ts`, `.tsx`, `.mts`, `.cts`, or `tsconfig.json` files |
| Full JS/JSX Syntax (`check-syntax.js`) | **Passed** | All JS/JSX files across `shared`, `pc-agent`, `mobile`, `scripts` |
| Unit & Integration Suites (`npm run check`) | **Passed (63/63)** | `shared` (19), `pc-agent` (18), `mobile` (26) |
| Expo Config & SDK Check (`expo-doctor`) | **Passed (18/18)** | Expo SDK 53 dependency & plugin alignment |
| Metro Production Export (`export:android` / `export:web`) | **Passed** | Compiled Hermes `.hbc` (`7.05 MB`) and Web bundle (`4.39 MB`) |
| `pc-agent` Production Dependency Audit (`--omit=dev`) | **0 vulnerabilities** | Verified cleanly |
| `shared` Production Dependency Audit (`--omit=dev`) | **1 high (`zod < 4.6.6`)** | Mitigated before parsing by strict byte caps (`64 KiB` JSON / `1.5 MiB` frame); `zod 3.x` pinned for Expo SDK 53 compatibility |
| `mobile` Build Tooling Audit (`--omit=dev`) | **35 tooling advisories** | Transitive `tar`/`postcss`/`glob`/`uuid`/`zod` inside Expo CLI / RN 0.79; upgrading to `expo@58` breaks Expo SDK 53 |

---

## Pre-Distribution Real-Device QA Checklist (Required Before Public Release)

Because automated tests ran inside a `linux/x64` headless verification environment with mocked Win32 drivers and without physical Android/Windows radios:
1. Build & install the EAS `.apk` (`npx eas-cli build --platform android --profile preview`) on a physical Android phone.
2. Verify live Windows 10/11 pairing via QR camera, LAN manual IP, and BLE GATT.
3. Confirm physical `SendInput` cursor movement, multi-monitor GDI capture (`480p`/`720p`/`1080p`), Wi-Fi file transfer, clipboard sync, launcher, virtual gamepad, lock/sleep, and emergency stop controls.
