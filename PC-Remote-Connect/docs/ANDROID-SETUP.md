# Android Setup Guide — PC Remote Connect

Run **PC Remote Connect** on Android either via **Expo Go** (instant Wi-Fi mode) or via a compiled **EAS APK / Development Build** (full Wi-Fi + Bluetooth LE + Voice ASR support).

---

## 1. Choosing Between Expo Go and an Android APK

| Feature | Stock Expo Go | EAS Development / Preview / Production APK |
|---|---|---|
| Wi-Fi QR & Manual Code Pairing | Supported | Supported |
| Touchpad, Keyboard & Media Control | Supported | Supported |
| Live View-Only Screen Preview (Wi-Fi) | Supported | Supported (plus native `expo-screen-orientation` landscape lock) |
| File Transfer, Clipboard, Presentation, Browser, Launcher, Gamepad, Monitor, Power (Wi-Fi) | Supported | Supported |
| **Bluetooth LE (`react-native-ble-plx`) Transport** | **Not Available** | **Supported** |
| **Native Microphone Voice Recognition (`expo-speech-recognition`)** | **Fallback Manual Phrases Only** | **Supported** |

---

## 2. Running with Expo Go (Wi-Fi Development & Quick Testing)

1. Ensure the PC and Android device share the same private Wi-Fi LAN.
2. Start the Metro bundler from `PC-Remote-Connect/`:
   ```bash
   npm --prefix mobile install
   npm run mobile:start
   ```
3. Open **Expo Go** on Android and scan the terminal QR code.
4. Confirm in **Settings / Home** that **Bluetooth** shows `Not Available (Expo Go)` cleanly while **Wi-Fi** is `Ready`.

---

## 3. Running an Installable APK (`preview` / `production` / `development`)

Follow [`APK-BUILD.md`](APK-BUILD.md) to compile your APK on Expo EAS cloud servers (no local Android Studio required).

Once installed on Android:
- **Camera (`CAMERA`):** Requested only when you tap **QR Code** to scan the PC pairing screen.
- **Nearby Devices (`BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`):** Requested only when scanning or connecting over Bluetooth LE (`neverForLocation: true` on Android 12+, so precise GPS location is never required).
- **Microphone (`RECORD_AUDIO`):** Requested only when you tap **Start Listening** inside **Voice Control**.

---

## 4. First Connection Checklist

1. Start Windows PC Agent (`npm run agent:start`).
2. Generate a pairing QR in **`http://127.0.0.1:48721`**.
3. Tap **Pair PC** on Android -> Scan QR (or enter LAN IP + `48720` + 8-char code).
4. Click **Approve** on the Windows PC Control UI.
5. Verify the Home screen shows **Connected** with your PC name and active transport (`Wi-Fi` or `Bluetooth`).
