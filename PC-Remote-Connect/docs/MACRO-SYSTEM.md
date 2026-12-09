# Macro & Automation System Architecture (`PC Remote Connect` v1.0.0)

Stage 15 introduces a structured, allowlisted **Macros & Custom Remote Workflows** automation layer across `@pc-remote-connect/shared` and the Android Expo app (`mobile/features/macros/`), reusing the verified Stage 7–13 encrypted Wi-Fi (`WiFiTransport`) and Bluetooth LE (`BluetoothTransport`) controllers without altering transport primitives or executing shell commands on Windows.

## 1. Architecture Components

| Layer | File | Responsibility |
|---|---|---|
| Shared Protocol | `shared/protocols/macros/MacroProtocol.js` | Action category enums, navigation route allowlist, sensitivity classification, secret-free export sanitization, and customizable starter presets (`Work Mode`, `Presentation Mode`, `Media Mode`, `Study Mode`). |
| Shared Validation | `shared/protocols/macros/MacroValidation.js` | Strict Zod schemas (`MacroActionSchema`, `MacroDefinitionSchema`, `MacroExportBundleSchema`, `MacroHistoryEntrySchema`) blocking unknown categories, shell executables, or oversized delays/text. |
| Action Registry | `mobile/features/macros/services/MacroActionRegistry.js` | Translates each approved macro category into validated protocol commands (`mouse.*`, `keyboard.*`, `media.*`, `launcher.launch`, `presentation.*`) or local Expo Router navigation. |
| Workflow Validator | `mobile/features/macros/services/MacroValidator.js` | Validates workflow edits, safe step reordering, import JSON structure, conflict detection (`id` / `name`), and secret/script rejection. |
| Execution Engine | `mobile/features/macros/services/MacroEngine.js` | Executes enabled steps sequentially with per-step timeouts (`1s–30s`), configurable delays (`0–10,000 ms`), Pause/Resume gating, Target PC checks, and Stop cancellation. |
| Session Lifecycle Manager | `mobile/features/macros/services/MacroExecutionManager.js` | Hooks `defaultConnectionManager` events (`REVOKED`, `DISCONNECTED`, `RECONNECT_FAILED`) directly into `MacroEngine.abortOnRevocation()`. |
| Local Persistence & Export | `mobile/features/macros/services/MacroStorageService.js` | Persists workflows & settings in non-secret `AsyncStorage`, generates sanitized JSON export bundles, and parses manual imports safely. |
| History Log | `mobile/features/macros/services/MacroHistory.js` | Records bounded (`<= 50`) execution summaries (`completed`, `cancelled`, `revoked`, `failed`) excluding typed text and secrets. |
| State Store | `mobile/features/macros/store/MacroStore.js` | Zustand store (`useMacroStore`) powering Library, Builder, Details, History, and Settings screens. |

## 2. Single-PC Architecture Compatibility

Because Stage 14 multi-PC simultaneous switching was not implemented in this codebase, Stage 15 preserves the single-active-session `ConnectionManager` model while allowing workflows to specify `targetPcDeviceId`:
- `'any'`: runs against whichever paired Windows PC is currently authenticated.
- Specific saved `deviceId` (from `pcInfo` / `recentConnections`): `MacroEngine` verifies `activePcInfo.deviceId === macro.targetPcDeviceId` before running and aborts with `MACRO_WRONG_TARGET_PC` if another PC is connected.

## 3. Approved 8 Action Categories

1. `mouse_click` (`mouse.click`, `mouse.doubleClick`, `mouse.rightClick`, `mouse.middleClick`)
2. `keyboard_shortcut` (`ALLOWED_SHORTCUT_IDS` only, e.g. `ctrl+c`, `alt+tab`, `alt+f4`)
3. `text_input` (`keyboard.text`, max `500` chars)
4. `media_control` (`media.play`, `pause`, `toggle`, `next`, `previous`, `stop`, `volumeUp`, `volumeDown`, `mute`, `unmute`)
5. `scroll` (`mouse.scroll`, bounded `deltaX` / `deltaY` `-200..200`)
6. `launch_app` (`launcher.launch` via PC Agent allowlisted `appId`)
7. `presentation_nav` (`presentation.start`, `next`, `previous`, `end`, `blackScreen`)
8. `app_navigate` (allowlisted `PC Remote Connect` routes only)
