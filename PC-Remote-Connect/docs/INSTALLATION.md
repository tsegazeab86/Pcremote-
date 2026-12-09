# Installation Guide — PC Remote Connect (v1.0.0)

This guide covers clean setup of the entire **PC Remote Connect** monorepo (`shared/`, `pc-agent/`, and `mobile/`).

## Prerequisites

1. **Windows 10 or Windows 11 (x64)** for the PC Agent host:
   - **Node.js `20.0.0` or newer** (recommended: Node.js 20 LTS or 22 LTS from [nodejs.org](https://nodejs.org/)).
   - **npm `>= 10`** (bundled with Node.js).
   - Optional: Windows Bluetooth 4.0+ adapter supporting **BLE Peripheral / GATT Server** role if using Bluetooth mode.
2. **Android Device (Android 10 / API 29+ recommended):**
   - **Wi-Fi Quick Start:** Install **Expo Go** from Google Play Store.
   - **Full Features (BLE + Voice ASR):** Install a custom **EAS Build `.apk`** (see [`APK-BUILD.md`](APK-BUILD.md)).
3. **Network:** Connect both devices to the same private Wi-Fi network or mobile hotspot.

---

## Step 1: Verify Node.js & Repository Layout

```bash
cd PC-Remote-Connect
node -v   # Must print v20.x or newer
npm -v
```

Confirm directory contents:
- `shared/` — Shared JavaScript protocols, schemas, crypto helpers
- `pc-agent/` — Windows Desktop Agent
- `mobile/` — Expo React Native Android application
- `scripts/` — `check-js-only.js`, `check-syntax.js`, `benchmark-stage12.mjs`

---

## Step 2: Install Dependencies

### Windows Quick Batch Installer (Recommended for End Users)
Double-click:
```text
pc-agent\scripts\install-pc-agent.bat
```
It verifies Node.js `>= 20` and installs dependencies for `shared/` and `pc-agent/`.

### Manual Monorepo Install (Developers & Mobile Builders)
```bash
npm --prefix shared install
npm --prefix pc-agent install
npm --prefix mobile install
```

---

## Step 3: Verify Integrity Before First Run

```bash
npm run check
npm run mobile:doctor
```

Expected output:
- `JavaScript-only check PASSED: 0 .ts/.tsx/tsconfig.json files`
- `Syntax check PASSED` across all `.js` / `.jsx` source files
- All `shared`, `pc-agent`, and `mobile` test suites pass
- `expo-doctor`: `18/18 checks passed`

---

## Step 4: Next Steps

- Configure & start the Windows host: [`WINDOWS-AGENT-SETUP.md`](WINDOWS-AGENT-SETUP.md)
- Connect the Android app: [`ANDROID-SETUP.md`](ANDROID-SETUP.md)
- Build an installable Android APK without Android Studio: [`APK-BUILD.md`](APK-BUILD.md)
