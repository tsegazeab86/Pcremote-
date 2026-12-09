# PC Remote Connect — Platform & Transport Compatibility Matrix

## 1. Minimum Supported Targets

| Platform / Runtime | Minimum Baseline | Recommended Target | Notes |
| --- | --- | --- | --- |
| Android OS | Android 10 (API 29) | Android 12–15 (API 31–35) | Uses Android 12+ `BLUETOOTH_SCAN` / `BLUETOOTH_CONNECT` with `neverForLocation: true` |
| Windows OS (PC Agent) | Windows 10 x64 (Build 19041+) | Windows 11 x64 | Requires desktop session (Win32 `user32.dll` / `shell32.dll` / DXGI/GDI screen capture) |
| Node.js (PC Agent) | Node.js 20.0.0 LTS | Node.js 20+ / 22 LTS | Matches `engines.node >= 20.0.0` |
| Expo Runtime | Expo Development Build (SDK 53) | Production / Preview EAS APK | Expo Go is supported for UI/Wi-Fi only; native BLE & speech require Dev Build / APK |
| Web Preview | Modern Chromium / Firefox | Chrome Desktop | Useful for layout & settings inspection; native BLE and local LAN UDP beacons are unavailable in browsers |

## 2. Feature Availability by Environment & Transport

| Feature | Wi-Fi LAN (Android APK) | Bluetooth LE (Android Dev Build / APK) | Expo Go | Web Browser |
| --- | --- | --- | --- | --- |
| Touchpad & Mouse Control | Supported | Supported | Supported (Wi-Fi) | Preview UI |
| Smart Keyboard & Shortcuts | Supported | Supported | Supported (Wi-Fi) | Preview UI |
| Media & Volume Control | Supported | Supported | Supported (Wi-Fi) | Preview UI |
| Live Screen Preview | Supported (Encrypted Binary WS) | Disabled cleanly (bandwidth protection) | Supported (Wi-Fi) | Blocked by CORS/LAN rules |
| Sandboxed File Transfer | Supported (Encrypted Wi-Fi chunks) | Disabled cleanly (bandwidth protection) | Partial | Limited |
| Clipboard Sync, Browser, Presentation, Launcher, Gamepad, Monitor, Power | Supported | Supported (low-bandwidth commands) | Supported (Wi-Fi) | Preview UI |
| Voice Control (Mic STT) | Supported (`expo-speech-recognition`) | Supported | Fallback Manual Phrase Input | Browser Speech API if available |
| Native BLE GATT Discovery | N/A | Supported (`react-native-ble-plx`) | Unavailable (explicit notice shown) | Unsupported notice shown |

## 3. Protocol Version Compatibility Matrix

| Android Protocol | Windows PC Agent Protocol | Outcome |
| --- | --- | --- |
| `1.0.x` | `1.0.x` | Full compatibility (`PROTOCOL_CAPABILITIES` matched) |
| `1.y.x` | `1.z.x` (`y != z`) | Compatible; shared capability subset negotiated automatically |
| `1.x.x` | `2.0.0+` | Refused cleanly before session (`protocolUpgradeMobile`) |
| `2.0.0+` | `1.x.x` | Refused cleanly (`protocolUpgradeAgent` / `ERR_UNSUPPORTED_PROTOCOL_VERSION`) |
