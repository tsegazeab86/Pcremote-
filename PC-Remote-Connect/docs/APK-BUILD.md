# Android APK Build Guide (EAS Cloud Build)

**PC Remote Connect** (`mobile/`) uses **Expo SDK 53** and **EAS Build** (`mobile/eas.json`) to compile signed Android `.apk` and `.aab` binaries in the cloud—no local Android Studio or Android SDK installation is required.

---

## 1. Pre-Configured Build Identities (`mobile/app.json` & `mobile/eas.json`)

- **App Name:** `PC Remote Connect`
- **Android Package ID:** `com.pcremoteconnect.app`
- **Version:** `1.0.0` (`android.versionCode: 1`)
- **Backup Policy:** `android.allowBackup: false` (prevents cloud backup extraction of local pairings)
- **EAS Profiles (`mobile/eas.json`):**
  - `development` — Internal `.apk` with `expo-dev-client` (`developmentClient: true`) for testing native BLE + voice ASR against local Metro.
  - `preview` — Standalone internal `.apk` (bundled JS/Hermes bytecode, no Metro laptop required).
  - `production` — Standalone release `.apk` (`distribution: internal`, `buildType: apk`) ready for direct sideloading/verification.
  - `play-store` — Signed `.aab` (`app-bundle`) if submitting to Google Play Console.

---

## 2. Important Monorepo Prerequisite (`@pc-remote-connect/shared`)

`mobile/package.json` imports `"@pc-remote-connect/shared": "file:../shared"`.  
EAS Build uses `git` to archive your project when uploading to Expo build servers.

Before running `eas build`, ensure a Git repository root exists at **`PC-Remote-Connect/`** (the monorepo parent folder, not just `mobile/`) with `shared/` committed or tracked cleanly so the cloud builder sees `../shared`:

```bash
cd PC-Remote-Connect
git init        # if not already a git repository
git add .
git commit -m "Prepare PC Remote Connect v1.0.0 for EAS build"
```

*(Never commit `pc-agent/data/`, `.env`, `.p12`, or private keystores — `.gitignore` already excludes `node_modules/`, `.expo/`, `dist-*/`, `*.apk`, `*.aab`, and `*.env`.)*

---

## 3. Pre-Build Local Verification

Run these checks before triggering a cloud build:

```bash
cd PC-Remote-Connect
npm run check
npm run mobile:doctor
npm --prefix mobile run export:android -- --output-dir dist-verify-android
# Clean up temporary export check afterwards:
rm -rf mobile/dist-verify-android
```

---

## 4. Building the Android APK via EAS CLI

1. **Log in to your Expo account (interactive step required once):**
   ```bash
   npx eas-cli login
   ```
2. **Initialize EAS project ID (first time only, inside `mobile/`):**
   ```bash
   cd mobile
   npx eas-cli init
   ```
   *(This writes `extra.eas.projectId` cleanly into `mobile/app.json`.)*
3. **Build Standalone Test/Release APK (`preview` or `production`):**
   ```bash
   # Standalone testing APK:
   npx eas-cli build --platform android --profile preview

   # OR standalone v1.0.0 release APK:
   npx eas-cli build --platform android --profile production

   # OR Expo Dev Client APK (BLE + Voice ASR + Metro reload):
   npx eas-cli build --platform android --profile development
   ```
4. **Download & Install:**
   When EAS completes, scan the QR link or download the `.apk` artifact onto your Android device (`Install unknown apps` enabled for your browser/Files app).

---

## 5. Sandbox Build Status Notice (Honest Disclosure)

In this Stage 12 automated verification environment:
- `expo-doctor` (`18/18` checks) and `expo export --platform android` (`3,230` modules -> `.hbc` `7.05 MB`) **succeeded cleanly**.
- **`eas-cli` cloud build was NOT executed** because no authenticated Expo session exists in the offline sandbox and public distribution is disabled awaiting owner approval. Therefore, **no `.apk` artifact has been generated or installed on a physical phone yet**.
