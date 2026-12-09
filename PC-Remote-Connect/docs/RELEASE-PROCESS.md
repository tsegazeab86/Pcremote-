# PC Remote Connect — Controlled Release Process

## 1. Release Readiness Gates

Every `MAJOR.MINOR.PATCH` release must pass all gates before building final Windows / Android artifacts:

1. **Git Hygiene (Note on Current Workspace):**
   - If deploying under team Git hosting, verify clean branch status (`git status --clean`), create release branch `release/vX.Y.Z`, and tag `vX.Y.Z` after verification.
   - *(Note: The current local project folder does not yet have `.git` initialized; run `git init && git add . && git commit -m "chore: baseline v1.0.0"` before tagging.)*
2. **Automated Code & Consistency Gate:**
   - Run `npm run check` at repository root:
     - `check:js-only` (0 TypeScript files)
     - `check:syntax` (Babel parse across `shared/`, `pc-agent/`, `mobile/`, `scripts/`)
     - `check:maintenance` (synchronized SemVer across manifests & config, doc completeness, zero committed `.env` / signing secrets)
     - `shared:test`, `agent:test`, `mobile:test` (all automated suites passing)
3. **Expo Doctor & Metro Export Gate:**
   - `npm --prefix mobile run doctor` (`18/18` checks passed)
   - `npx expo export --platform android` & `npx expo export --platform web` cleanly compile without bundle errors (delete temporary export folders before packaging/committing).
4. **Security & Audit Gate:**
   - `npm --prefix pc-agent audit --omit=dev` (0 critical/high unmitigated runtime risks)
   - Verify `.env.example` files contain placeholders only and no keystore (`.jks`, `.keystore`, `.p12`) or `.env` files exist in the tree.
5. **Artifact Build (User-Triggered Only):**
   - **Android APK:** Run `eas build --platform android --profile production` (or `preview`) inside `mobile/` with Expo EAS authentication (`docs/APK-BUILD.md`).
   - **Windows PC Agent:** Package `pc-agent/` + `shared/` (or run `pc-agent\scripts\install-pc-agent.bat` on target Windows 10/11).
6. **Pre-Publish Physical Device Smoke Verification Checklist:**
   - Install signed APK on a physical Android 10–15 device.
   - Start Windows PC Agent on Windows 10/11 (`127.0.0.1:48721` Admin UI).
   - Verify QR Pairing, Wi-Fi Touchpad/Keyboard/Screen Preview, Bluetooth LE Dev-Build transport, File Transfer, and Clean Disconnect / Revoke.
7. **Post-Release Notes:**
   - Update `docs/RELEASE-NOTES.md` with changes, minimum compatible versions, and known limitations.
