# PC Remote Connect — Safe Update & Rollback Guide

## 1. User-Controlled Update Philosophy

PC Remote Connect **never** silently downloads APKs, **never** bypasses Android installation confirmations, and **never** auto-installs unverified binaries in the background. Updates are strictly user-initiated.

Inside the Android app (**More -> Settings -> Version, Compatibility & Updates**):
- Users can inspect the local Android app version, protocol version, connected PC Agent version, and live compatibility status (`Compatible` or `Major Version Mismatch`).
- Tapping **Check Updates & Compatibility** checks either the local release baseline or an explicitly configured read-only release metadata JSON (`EXPO_PUBLIC_RELEASE_MANIFEST_URL`) validated via Zod (`UpdateCompatibilityService.js`).

## 2. Upgrading the Windows PC Agent (Preserving Pairings & Allowlists)

Before installing a new Windows PC Agent release:

1. Close any running PC Agent instance cleanly (`Ctrl+C` or via the localhost Admin Control UI stop button).
2. Back up `<pc-agent>/data/` (specifically `agent-identity.json`, `trusted-devices.json`, and `allowed-apps.json`). Note: the agent also maintains `.bak` mirrors automatically on writes.
3. Extract or pull the updated release into the `pc-agent/` directory (without overwriting `<pc-agent>/data/`).
4. Run `pc-agent\scripts\install-pc-agent.bat` (or `npm install --omit=dev`).
5. Launch `pc-agent\scripts\start-pc-agent.bat` and confirm `/health` reports the new `agentVersion` and preserved device count.

## 3. Upgrading the Android APK

1. Build or obtain the verified APK signed with the same release/preview Android keystore (`com.pcremoteconnect.app`) with a higher `android.versionCode`.
2. Install manually via Android OS package installer (`adb install -r` or opening the verified `.apk`).
3. Because `expo-secure-store` entries stay bound to the app package & signing key on the device, previously paired Windows PCs remain saved unless you uninstall the app or revoke trust from the PC Agent.

## 4. Rollback Procedure

- **PC Agent Rollback:** Stop the agent, restore the previous `pc-agent/` release code alongside your backed-up `pc-agent/data/` folder, and restart. If a corrupted JSON file occurred during crash, `DeviceRegistry` and `AppLauncherController` automatically recover from `.bak` on startup.
- **Android Rollback:** Android prevents downgrading a lower `versionCode` over a newer install. To roll back Android safely, export/note nothing secret, uninstall the newer APK, install the older APK, and perform a clean 1-minute QR or Bluetooth pairing with the PC Agent.
