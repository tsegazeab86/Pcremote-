# Automation & Macro Security Specification

Stage 15 maintains the security guarantees established across Stages 7–13 of **PC Remote Connect**: no unauthenticated execution, no arbitrary OS commands, and strict schema validation before persistence or dispatch.

## 1. Strict Command Allowlisting (Zero Shell Execution)

- **Shared & Agent Parity:** Every remote macro step builds an existing Stage 5–10 protocol command (`MouseCommandSchema`, `KeyboardCommandSchema`, `MediaCommandSchema`, `LauncherCommandSchema`, `PresentationCommandSchema`) encrypted inside `ENCRYPTED_ENVELOPE` over `WiFiTransport` or `BluetoothTransport`.
- **Blocked Categories & Payloads:** `MacroValidation.js` and `CommandDispatcher.js` explicitly reject arbitrary shell commands, scripts, `cmd.exe`, `powershell.exe`, `pwsh.exe`, `wscript.exe`, `cscript.exe`, `mshta.exe`, arbitrary `.exe` paths inside workflows, or unlisted keyboard shortcuts (`ctrl+alt+del`).
- **Allowlisted App Launches:** `launch_app` invokes `launcher.launch` strictly by PC-Agent-approved `appId`, which the Windows PC Agent resolves against its signed/owner-approved `allowed-apps.json` using Win32 `ShellExecuteW`.
- **Bounded Navigation:** `app_navigate` routes must match `MACRO_ALLOWED_NAV_ROUTES` verbatim, preventing external URLs or arbitrary deep links.

## 2. Confirmation, Target Binding & Abort Controls

- **Planned Action Preview:** By default (`confirmBeforeRun: true`), AND always when sensitive steps exist (`alt+f4`, `launch_app`, `text_input`), the UI presents **MacroConfirmModal** listing the macro name, Target PC, sensitivity notice, and every planned step before dispatch.
- **Target PC Guard:** Workflows bound to a specific `targetPcDeviceId` fail cleanly with `MACRO_WRONG_TARGET_PC` if a different PC is currently connected.
- **Immediate Revocation & Disconnect Abort:** `MacroExecutionManager` listens to `ConnectionManager` events (`REVOKED`, `DISCONNECTED`, `RECONNECT_FAILED`) and immediately interrupts active step waits/delays (`MACRO_SESSION_REVOKED`) so remaining steps never fire after trust loss or disconnection.
- **Per-Step Timeouts:** Individual remote steps time out cleanly within configured limits (`1s–30s`, default `8s`) without hanging the engine.

## 3. Non-Secret Storage & Import/Export Safety

- **No Secrets Exported:** `sanitizeMacroExportRecord` strips non-schema fields and excludes session tokens, pairing codes, PINs, passwords, and cryptographic keys from both local history and exported JSON bundles (`schemaVersion: 1`).
- **Validated Manual Imports Only:** `validateMacroImportJson` rejects malformed JSON, unsupported `schemaVersion`, disallowed scripts, or credential keys, highlights duplicate IDs/names for user resolution (`Import as Copy` vs `Skip Duplicates`), and **never auto-executes** imported macros.
- **Private History:** `MacroHistory` records status metadata (`macroName`, `completedSteps`, `totalSteps`, `durationMs`, error key) and never logs `text_input` payloads or secrets.
