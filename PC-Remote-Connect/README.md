# PC Remote Connect

**Version:** `1.0.0` | **Language:** JavaScript (`ES6+` / `.js` / `.jsx`, zero TypeScript) | **Protocol:** `1.0.0`

**PC Remote Connect** is an Android-to-Windows 10/11 remote-control monorepo engineered with encrypted local **Wi-Fi WebSocket (`ws`/`wss`)** and **Bluetooth Low Energy (`BLE GATT`)** transports. It pairs an Expo/React Native Android controller with a Node.js Windows Desktop Agent using **X25519 key agreement**, **XSalsa20-Poly1305 AEAD encryption**, **Win32 native FFI (`koffi`)**, and zero shell execution.

---

## 1. Project Name and Overview

PC Remote Connect lets you securely control your Windows 10 or Windows 11 desktop from an Android phone on your local network or nearby via Bluetooth LE—without routing desktop screen frames, keystrokes, passwords, or files through third-party cloud relays.

---

## 2. Key Features

- **Home Dashboard & Connection Manager:** Saved trusted PCs, QR camera pairing scanner, manual LAN IP/code pairing, BLE nearby scan, **Automatic** transport selection (Wi-Fi preferred with BLE fallback), and manual Wi-Fi/BLE transport switching without duplicate sessions.
- **Advanced Touchpad & Mouse Controller:** Relative pointer movement with acceleration & sub-pixel remainders, single-tap left click, two-finger right click, drag lock, two-finger smooth scrolling, zoom controls, sensitivity tuning, and pointer speed preferences.
- **Smart Keyboard & Media Controller:** Direct UTF-16 text injection, special/navigation keys, sticky `Ctrl`/`Alt`/`Shift`/`Win` modifiers with automatic disconnect release, interactive quick shortcuts, playback controls (`Play/Pause`, `Next`, `Prev`, `Stop`), and system volume slider/buttons.
- **Live View-Only Screen Preview (Wi-Fi Only):** Native Win32 GDI capture (`koffi`), worker-thread `sharp` JPEG/WebP compression, binary `SCRN` v1 AEAD video frames, adaptive/manual resolution (`Auto`, `480p`, `720p`, `1080p`) & FPS (`5–30`), multi-monitor selection, full-screen landscape lock, and Windows Privacy Monitor banner with instant owner **Stop Sharing**.
- **Stage 10 Controllers & PC Management (`/more`):**
  - **Voice Control:** Press-to-talk intents (EN + extensible AM) with allowlisted navigation/media/volume actions and confirmed PC disconnect (`expo-speech-recognition` in Dev Build / APK; manual phrase fallback in Expo Go).
  - **Bidirectional File Transfer (Wi-Fi Only):** Sandboxed non-overwrite `8 KiB` chunked uploads/downloads with traversal/symlink/reserved-name blocking.
  - **Manual Clipboard Sync:** Privacy-first **Send to PC** / **Get from PC** (`<= 8192` chars via Win32 `CF_UNICODETEXT`), zero background clipboard polling.
  - **Presentation Controller:** Slide Next/Previous, Start Slideshow (`F5`), End Show (`Esc`), Black Screen (`B`), and presenter timer.
  - **Browser Controller:** Back, Forward, Refresh, Scroll, Tab switch/open, and confirmed Close Tab.
  - **Allowlisted App Launcher:** Search, Favorites, Recents, and confirmed custom `.exe`/`.lnk` shortcuts using Win32 `ShellExecuteW` (never arbitrary shells).
  - **Virtual Gamepad:** Touch analog stick (`WASD`), D-pad (`Arrow` keys), ABXY, LB/RB, Start/Back with auto key-release.
  - **PC System Monitor:** Real-time CPU, RAM, disk, battery/AC, network, uptime, OS, and auto-pause toggle.
  - **Power Management:** Confirmed Lock, Sleep, Restart, and Shut Down via native Win32 power APIs.
  - **Macros & Custom Remote Workflows:** Visual workflow builder across 8 allowlisted action categories (`mouse_click`, `keyboard_shortcut`, `text_input`, `media_control`, `scroll`, `launch_app`, `presentation_nav`, `app_navigate`), customizable starter modes, Target PC checks, live Pause/Stop controls, immediate revocation abort, bounded execution history, and non-secret JSON import/export.
- **Internationalization & Design System:** NativeWind dark obsidian/cyan glassmorphic UI, Reanimated micro-interactions, haptics, and full **English (`en`)** + **Amharic (`am`)** translations.

---

## 3. Supported Platforms and Requirements

| Component | Minimum / Supported Target | Notes |
|---|---|---|
| **Windows PC Host** | Windows 10 / Windows 11 (x64) | Requires **Node.js `>= 20.0.0`** (tested on Node `v22.x`). Optional BLE Peripheral adapter for Bluetooth GATT mode. |
| **Android Device** | Android 10+ (API 29+) recommended | Expo Go supports **Wi-Fi LAN** mode only. **EAS Build APK** required for native BLE GATT & Android speech recognition. |
| **Network** | Shared LAN / Mobile Hotspot | Private IPv4 LAN required for Wi-Fi (`TCP 48720` default + `UDP 48721` discovery). PC Admin UI binds exclusively to `127.0.0.1:48721`. |
| **Cloud / Tooling (for APK)** | Expo Account + `eas-cli >= 15` | Cloud APK builds require no local Android Studio (`mobile/eas.json` configured). |

---

## 4. Architecture Overview

```
+------------------------------------+             Encrypted LAN Wi-Fi (WS/WSS + Binary SCRN)
|   Android App (mobile/, Expo 53)   | <========================================================>
|   Expo Router + Zustand + Zod      |
|   WiFiTransport | BluetoothTransp. | < - - - -  Encrypted BLE GATT (Chunked <= 8192B)  - - - ->
+------------------------------------+
                 ^                                                |
                 | @pc-remote-connect/shared                      v
                 | (Schemas, X25519+XSalsa20,        +------------------------------------------+
                 +---------------------------------> | Windows PC Agent (pc-agent/, Node.js 20+)  |
                                                     | WebSocketServer + BluetoothServer (@bleno) |
                                                     | PairingManager + DeviceRegistry + Sandbox  |
                                                     | Koffi Win32 Input / GDI Screen / Clipboard |
                                                     | Localhost Admin UI (127.0.0.1:48721)       |
                                                     +------------------------------------------+
```

- See [`docs/PROTOCOL.md`](docs/PROTOCOL.md), [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md), and [`docs/ANIMATION_EFFECTS.md`](docs/ANIMATION_EFFECTS.md).

---

## 5. Security Model

- **Zero Unauthenticated Commands:** Pre-auth connections may only send `PING`, `PAIR_REQUEST`, or `AUTH_SESSION`. Commands before trust completion are rejected (`ERR_UNAUTHORIZED`) and logged.
- **Owner-Approved Single-Use Pairing:** Android sends an ephemeral/identity X25519 public key + nonce + 8-char single-use QR/manual code (`120s` TTL, rate-limited to `5` attempts/min). Trust is persisted **only** after explicit Windows owner approval.
- **Per-Session E2EE + Anti-Replay:** Every Wi-Fi or Bluetooth session derives a unique 256-bit key (`X25519 + clientNonce + serverNonce + pairingId/challengeId` via SHA-512) and authenticates every message with **XSalsa20-Poly1305 AEAD** (`ENCRYPTED_ENVELOPE`) and strictly monotonic sequence numbers.
- **Localhost-Hardened Control UI:** `http://127.0.0.1:48721` checks `Host` and `Origin` headers, sets `Content-Security-Policy` + `X-Frame-Options: DENY` + `X-Content-Type-Options: nosniff`, and requires a per-process `X-Admin-CSRF` token on all state-mutating POST endpoints.
- **Zero Shell Execution:** All OS interactions use strict Zod allowlists mapped directly to Win32 FFI (`user32.dll`, `gdi32.dll`, `kernel32.dll`, `shell32.dll`, `powrprof.dll`, `advapi32.dll`). No `child_process`, `cmd.exe`, or `powershell.exe` execution is used.
- **Safe Teardown:** Disconnect or revocation automatically releases held keyboard/gamepad virtual keys, purges `.pcr-part-*` partial uploads, and halts GDI screen capture.

---

## 6. Project Structure

```
PC-Remote-Connect/
├── .env.example                 # Optional non-secret PC Agent environment settings
├── package.json                 # Monorepo verification & test scripts (v1.0.0)
├── README.md                    # Complete project guide
├── scripts/
│   ├── check-js-only.js         # Enforces 0 .ts/.tsx/tsconfig.json files
│   ├── check-syntax.js          # Parses all JS/JSX source files cleanly
│   └── benchmark-stage12.mjs    # Reproducible loopback & encoding benchmark
├── shared/                      # Shared Zod schemas, protocol constants, crypto, BLE codec
├── pc-agent/                    # Windows Node.js Agent, Win32 FFI, WS/BLE/Admin servers
│   ├── .env.example
│   └── scripts/
│       ├── install-pc-agent.bat # Windows Node 20+ dependency installer
│       └── start-pc-agent.bat   # Windows PC Agent launcher
├── mobile/                      # Expo 53 / React Native Android app + EAS config
└── docs/                        # Installation, setup, APK build, guide & release docs
```

---

## 7. Windows PC Agent Setup

Detailed instructions: [`docs/WINDOWS-AGENT-SETUP.md`](docs/WINDOWS-AGENT-SETUP.md) & [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

1. Install **Node.js 20 LTS or newer** on Windows 10/11.
2. Open PowerShell / Command Prompt in `PC-Remote-Connect/` (or double-click `pc-agent\scripts\install-pc-agent.bat`):
   ```bat
   npm --prefix shared install
   npm --prefix pc-agent install
   ```
3. Launch the agent (`npm run agent:start` or double-click `pc-agent\scripts\start-pc-agent.bat`).
4. Open the localhost dashboard in your PC browser: **`http://127.0.0.1:48721`**.

> **Windows Packaging Note:** Because `pc-agent` relies on native N-API prebuilds (`koffi`, `sharp` libvips/libjpeg-turbo, optional `@stoprocent/bleno` WinRT), no standalone monolith `.exe` installer was compiled; running via Node.js LTS + the included `.bat` scripts is the verified deployment model.

---

## 8. Android Application Setup

Detailed instructions: [`docs/ANDROID-SETUP.md`](docs/ANDROID-SETUP.md).

- **Option A — Stock Expo Go (Quick Wi-Fi Mode):**
  ```bash
  npm --prefix mobile install
  npm run mobile:start
  ```
  Scan the Metro QR code with **Expo Go**. Wi-Fi pairing, touchpad, keyboard, media, screen preview, and Wi-Fi tools run immediately; BLE & native voice ASR require an EAS APK.
- **Option B — EAS APK Build (Full Native Hardware Support):** Required for **Bluetooth LE (`react-native-ble-plx`)** and native **Android Speech Recognition (`expo-speech-recognition`)**.

---

## 9. Building Android APK (EAS Cloud Build)

Detailed instructions: [`docs/APK-BUILD.md`](docs/APK-BUILD.md).

No local Android Studio is required. `mobile/eas.json` defines `development`, `preview` (`.apk`), `production` (internal `.apk`), and `play-store` (`.aab`).

```bash
# Ensure git workspace tracks ../shared (see docs/APK-BUILD.md if not inside a git repo yet)
npx eas-cli login
cd mobile
npx eas-cli build --platform android --profile preview
```

> **Honest Build Disclosure:** `eas-cli` is not globally authenticated inside this automated verification sandbox, so no `.apk` binary has been compiled or installed on physical Android hardware yet. Expo's Android JS/Hermes bundle (`export:android`, 3,230 modules -> `7.05 MB` `.hbc`) and `expo-doctor` (`18/18` checks) pass locally.

---

## 10. First-Time Pairing Instructions

1. On Windows (`http://127.0.0.1:48721` or terminal key `p`), click **Generate Pairing QR**.
2. On Android, open **Pair PC** and select:
   - **QR Code:** Point camera at the Windows Control UI QR (`CAMERA` permission).
   - **Wi-Fi Manual Code:** Enter LAN IP, port (`48720`), and the 8-character single-use pairing code.
   - **Bluetooth BLE (APK / Dev Build):** Grant **Nearby Devices**, select your PC, and enter the pairing code.
3. On Windows, click **Approve** (or press `a`). Cryptographic keys stay bound to your PC profile (`ws`/`wss` and `bleDeviceId` merge onto the same PC card).

---

## 11. Wi-Fi Usage Instructions

- Connect Android and Windows to the same private Wi-Fi router or Windows mobile hotspot.
- Allow TCP port **`48720`** (and optional UDP **`48721`** for discovery beacons) through Windows Defender Firewall when prompted for **Private** networks.
- In **Home -> Connection Manager**, select **Automatic** or **Wi-Fi Local Network** to connect via `AUTH_SESSION` without re-pairing.

---

## 12. Bluetooth Usage Instructions

- Available in **EAS Development Build / Preview / Production APK** (stock Expo Go marks Bluetooth as `Not Available`).
- Keep your Windows Bluetooth radio **On** and verify `@stoprocent/bleno` WinRT advertising is active in `http://127.0.0.1:48721`.
- Pointer moves automatically coalesce at `28 ms` to keep BLE GATT responsive. High-bandwidth **Live Screen Preview** and **File Transfer** stay gated to Wi-Fi (`SCREEN_WIFI_REQUIRED` / `TRANSPORT_UNAVAILABLE`).

---

## 13. Live Screen Preview Usage

1. Connect over **Wi-Fi Local Network**.
2. Open the **Screen** tab and tap **Start Preview** (never starts automatically).
3. Use **Quality** to tune **Resolution** (`Auto`, `480p`, `720p`, `1080p`), **FPS** (`5–30`), and Windows monitor index.
4. Tap **Stop Preview** on Android or **Stop Sharing** in Windows `http://127.0.0.1:48721` at any time. **Note:** Screen Preview is **view-only**.

---

## 14. Stage 10 Controllers Usage

Open the **More** tab (or Home shortcuts) when connected:
- **Voice Control:** Hold/tap **Start Listening** (or enter manual EN/AM phrases); e.g. `"open touchpad"`, `"pause media"`, `"volume up"`, `"disconnect pc"`.
- **File Transfer (Wi-Fi Only):** Browse sandbox folder, upload from Android documents, or download to Android cache/share sheet (`<= 25 MiB` default, never overwrites existing files).
- **Clipboard Sync:** Toggle sync ON, then explicitly tap **Send to PC** or **Get from PC**.
- **Presentation / Browser / Launcher / Gamepad / Monitor / Power:** Use dedicated screens; closing browser tabs, adding shortcuts, disconnecting via voice, and all power actions (`Lock`, `Sleep`, `Restart`, `Shut Down`) require explicit confirmation.

---

## 15. Settings & Language Support

- Open **Settings** on Android to switch **Language** between **English (`EN`)** and **Amharic (`AM`)**, adjust **Theme** (`Dark` / `Light` / `System`), toggle **Haptic Feedback**, and manage touchpad sensitivity / trusted PCs.

---

## 16. Environment Configuration

Copy `.env.example` (or `pc-agent/.env.example`) only if overriding defaults (`PC_AGENT_PORT=48720`, `PC_AGENT_ADMIN_PORT=48721`, `PC_AGENT_TRANSFER_DIR`, `PC_AGENT_MAX_FILE_BYTES=26214400`, optional `PC_AGENT_TLS_CERT`/`PC_AGENT_TLS_KEY`). **Never** commit real private keys, `data/` identity files, or credentials.

---

## 17. Running Tests & Checks

```bash
npm run check          # JS-only check + full Babel JS/JSX syntax check + shared/pc-agent/mobile test suites
npm run mobile:doctor  # Expo SDK dependency & config validation (18/18 checks)
npm run benchmark      # Reproducible container/loopback throughput & sharp 720p encoding benchmark
```

---

## 18. Performance & Loopback Benchmark Disclosure

Measured on this verification environment (`Node v22.23.5`, `linux/x64` 2-vCPU container, loopback `127.0.0.1`, mocked Win32 `SendInput`) via `npm run benchmark`:
- **PC Agent Cold Start / Stop:** `15.26 ms` start / `6.26 ms` stop (`pairing handshake: 777.07 ms`).
- **Encrypted Mouse Move Loopback (`100` msgs, X25519 + XSalsa20-Poly1305):** `1.507 ms` mean RTT (`p50: 1.15 ms`, `p95: 2.561 ms`, `663 cmd/s`; production rate-limiter enforces `150 cmd/s` ceiling).
- **Encrypted 1 MiB Chunked File Transfer (`128 × 8 KiB`):** Upload `374.16 ms` (`2.67 MiB/s`), Download `303.97 ms` (`3.29 MiB/s`).
- **Real `sharp` 1280×720 Encode (10-frame mean, Q=68):** JPEG `21.28 ms` (`30,756 B`), WebP `49.26 ms` (`21,634 B`).
- **Process Memory Snapshot:** `190.8 MB` RSS / `28.3 MB` heapUsed.

> **Important:** Real LAN Wi-Fi latency, physical Windows GDI `BitBlt`/`StretchBlt` overhead, BLE GATT throughput, and physical Android decoding depend on hardware, Wi-Fi congestion, and Windows display load and were **not** benchmarked on physical hardware here.

---

## 19. Troubleshooting

See [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) for firewall, Bluetooth adapter role, Expo Go limits, UAC elevation, and pairing diagnostics.

---

## 20. Security Notes & Best Practices

- Keep **Windows Firewall** rule limited to **Private Networks** (`Port 48720 TCP`).
- Never expose `48720` or `48721` to public router port-forwarding or untrusted public Wi-Fi.
- Close sensitive windows before starting **Live Screen Preview**.
- Revoke lost/old phones immediately in `http://127.0.0.1:48721` -> **Trusted Devices**.

---

## 21. Known Limitations

- **Screen Preview** is strictly view-only in v1.0.0.
- **Gamepad** emits deterministic Win32 `WASD`/Arrow/keyboard events (no ViGEm/XInput kernel driver).
- **Windows UIPI** blocks non-elevated `SendInput` from controlling Administrator UAC prompts or elevated apps.
- **GDI Desktop Capture** cannot grab frames while Windows is locked (`Win+L`) or showing a Secure Desktop UAC prompt.
- **Stock Expo Go** disables Bluetooth BLE and native Android speech recognition.

---

## 22. Release Notes & Maintenance Documentation

See [`docs/RELEASE-NOTES.md`](docs/RELEASE-NOTES.md) for v1.0.0 summary, verified checks, and real-device test checklist.

Long-term maintenance & release operations documentation:
- [`docs/MAINTENANCE.md`](docs/MAINTENANCE.md) — Monorepo ownership, weekly verification cadence, `.bak` recovery architecture
- [`docs/VERSIONING.md`](docs/VERSIONING.md) — SemVer policy & protocol MAJOR/MINOR compatibility enforcement
- [`docs/UPDATE-GUIDE.md`](docs/UPDATE-GUIDE.md) — User-controlled APK/Agent updates, backup preservation & rollback procedure
- [`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md) — OS baselines, transport matrix & protocol compatibility table
- [`docs/BUG-REPORTING.md`](docs/BUG-REPORTING.md) — Privacy-safe diagnostic report collector & UI/Agent crash recovery
- [`docs/RELEASE-PROCESS.md`](docs/RELEASE-PROCESS.md) — Pre-release gates, Git tagging workflow & hardware sign-off checklist
- [`docs/MACRO-SYSTEM.md`](docs/MACRO-SYSTEM.md) — Stage 15 automation engine, categories & single-PC compatibility
- [`docs/WORKFLOW-BUILDER.md`](docs/WORKFLOW-BUILDER.md) — Visual workflow builder, history & portability guide
- [`docs/AUTOMATION-SECURITY.md`](docs/AUTOMATION-SECURITY.md) — Strict allowlisting, confirmation & revocation abort rules

---

## 23. License & Attribution

Private application source created for **PC Remote Connect** (v1.0.0). Built using Node.js, Expo, React Native, TweetNaCl, Zod, Zustand, Express, `ws`, `koffi`, `sharp`, and `@stoprocent/bleno`.
