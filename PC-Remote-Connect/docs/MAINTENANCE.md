# PC Remote Connect — Long-Term Maintenance Guide

## 1. Architecture Ownership

PC Remote Connect is a three-package JavaScript ES6+ monorepo (`shared/`, `pc-agent/`, `mobile/`):

| Package | Location | Role | Runtime |
| --- | --- | --- | --- |
| `@pc-remote-connect/shared` | `shared/` | Shared SemVer versioning rules, Zod schemas, protocol constants, NaCl crypto session primitives | Node 20+ & React Native Metro |
| `@pc-remote-connect/pc-agent` | `pc-agent/` | Windows PC WebSocket/HTTP server, X25519 + XSalsa20-Poly1305 session engine, Win32 `koffi` drivers, sandboxed file transfers, localhost Admin UI | Node.js 20+ (Windows 10/11 target) |
| `pc-remote-connect-mobile` | `mobile/` | Expo React Native Android & Web client (`expo-router`, Zustand stores, gesture controllers, bilingual EN/AM UI) | Android 10+ (API 29+) / Expo SDK 53 |

## 2. Routine Maintenance Cadence

1. **Weekly / Pre-Release Verification (`npm run check`):**
   - `npm run check:js-only`: Enforces zero `.ts`, `.tsx`, `.mts`, `.cts`, or `tsconfig.json` files.
   - `npm run check:syntax`: Parses every JS/JSX file in `shared/`, `pc-agent/`, `mobile/`, and `scripts/` using `@babel/parser`.
   - `npm run check:maintenance`: Confirms version numbers match across manifests and shared constants, protocol schemas validate, documentation files are complete, and no `.env` or signing secrets exist in the tree.
   - `npm run shared:test`, `npm run agent:test`, `npm run mobile:test`: Runs all automated protocol, security, persistence recovery, transport, and diagnostic test suites.
2. **Expo & Dependency Health:**
   - Run `npm --prefix mobile run doctor` (`npx expo-doctor`) after any SDK or dependency update (target: 18/18 checks passed).
   - Run `npm --prefix pc-agent audit --omit=dev` and `npm --prefix mobile audit --omit=dev` monthly to inspect production advisories.
3. **Metro & EAS Bundle Smoke Checks:**
   - Validate Android (`npx expo export --platform android`) and Web (`npx expo export --platform web`) Metro compilation before building release APKs.

## 3. Data Persistence & Recovery Architecture

Critical local files are protected against torn writes and schema drift:

- **PC Agent Trusted Devices (`<dataDir>/trusted-devices.json`):** Written atomically via `.tmp` + rename after copying the previous valid snapshot to `trusted-devices.json.bak`. Supports migrating legacy Stage 7 bare-array files to `{ schemaVersion: 1, devices: [...] }`.
- **PC Agent Identity (`<dataDir>/agent-identity.json`):** Written atomically with `0o600` mode and `.bak` fallback so the PC cryptographic identity does not silently rotate on disk corruption.
- **PC Agent App Allowlist (`<dataDir>/allowed-apps.json`):** Written atomically with `.bak` fallback so custom `.exe` / `.lnk` shortcuts survive unclean shutdowns.
- **Android Trusted PCs (`expo-secure-store`):** `mobileCryptoCore.js` normalizes legacy and current records non-destructively, preserving trusted PC entries across app upgrades.

## 4. Known Honest Limitations & Open Verification Backlog

- **Physical Hardware Verification Pending:** Automated suites run against Node.js mocks and real localhost WebSocket/HTTP servers; physical Android APK installs (via `eas build`) and physical Windows 10/11 Win32 FFI (`koffi`) / Bluetooth LE (`@stoprocent/bleno` / `react-native-ble-plx`) validation must be completed on real devices during release sign-off.
- **Git Repository Status:** The workspace does not currently have an initialized `.git` repository (`git init` should be run and initial release tags created when adopting team source control; see `docs/RELEASE-PROCESS.md`).
