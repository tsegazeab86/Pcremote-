# Troubleshooting Guide — PC Remote Connect

Common diagnostics and fixes for Windows 10/11 PC Agent, local Wi-Fi, Bluetooth LE, and Android clients.

---

## 1. Wi-Fi Connection & Discovery Issues

### Phone cannot find Windows PC automatically
- Verify both Android and Windows are on the **same private Wi-Fi SSID** (not Guest Wi-Fi or AP/client-isolated public hotspots).
- Check Windows Firewall allows inbound TCP **`48720`** (and UDP **`48721`**) for **Private** network profiles.
- Use **Wi-Fi Manual Code** on Android and type the exact LAN IPv4 displayed in **`http://127.0.0.1:48721`** (`ws://192.168.x.x:48720`).

### `ERR_PAIRING_EXPIRED` or `ERR_PAIRING_REJECTED`
- Pairing codes are **single-use** and expire after **120 seconds**. Click **Generate Pairing QR** again on Windows.
- Exceeding 5 failed pairing attempts within 60 seconds temporarily rate-limits pairing (`ERR_RATE_LIMITED`)—wait 60 seconds and generate a fresh code.

---

## 2. Bluetooth LE (BLE GATT) Issues

### Bluetooth shows "Not Available (Expo Go)" on Android
- **Cause:** Stock **Expo Go** does not embed the native `react-native-ble-plx` module.
- **Fix:** Build and install an EAS APK (`preview`, `production`, or `development` profile) per [`APK-BUILD.md`](APK-BUILD.md).

### Windows PC Agent says Bluetooth Adapter Peripheral Role Unsupported
- **Cause:** Some Windows USB Bluetooth dongles support **Central** mode only (connecting to headphones/mice) and cannot advertise as a **GATT Server/Peripheral** via WinRT.
- **Fix:** Check `http://127.0.0.1:48721` -> `Bluetooth (BLE GATT)` card and Windows Device Manager -> Bluetooth adapter properties. Use **Wi-Fi Local Network** or a BLE Peripheral-capable Bluetooth 4.2/5.x adapter.

### Android 12+ Nearby Devices permission denied
- Open **Android Settings -> Apps -> PC Remote Connect -> Permissions -> Nearby devices** and select **Allow**. (`neverForLocation: true` is configured so Location/GPS permission is not needed.)

---

## 3. Live Screen Preview Issues

### "Wi-Fi Connection Required" (`SCREEN_WIFI_REQUIRED`)
- Screen streaming intentionally operates only over **Wi-Fi Local Network**. Switch transport from Bluetooth to Wi-Fi on the Home screen.

### Black screen or capture unavailable during UAC prompt / Windows Lock Screen
- Windows isolates the Secure Desktop (`Win+L` lock screen and Administrator UAC dialogs) from non-SYSTEM Win32 GDI `GetDC`/`StretchBlt` calls. Unlock the desktop first.

### Low FPS or frame drops at 1080p / 30 FPS
- Reduce **Resolution** to `Auto (Adaptive)` or `Medium (720p)` and **FPS** to `15 FPS`. High bitrate JPEG/WebP over busy Wi-Fi channels automatically triggers PC Agent backpressure frame drops (`> 256 KiB` socket buffer) to prevent latency lag.

---

## 4. Stage 10 Controllers & Windows Permission Limits

### File transfer rejected with `ERR_TRANSPORT_UNAVAILABLE`
- File uploads and downloads require an active **Wi-Fi** connection.

### `ERR_FILE_ALREADY_EXISTS` or `ERR_PATH_TRAVERSAL_BLOCKED`
- Uploaded filenames cannot contain slashes, `..`, or Windows reserved names (`CON`, `NUL`, etc.) and cannot overwrite an existing file inside `transferDir`. Rename or remove the destination file first.

### Voice Control microphone disabled in Expo Go
- Stock Expo Go lacks native `expo-speech-recognition`. Install an EAS APK for Android microphone voice commands, or use **Manual Phrase Entry** on `/more/voice` inside Expo Go.

### Mouse/Keyboard stops responding over an Administrator window (Task Manager / UAC)
- Windows **UIPI (User Interface Privilege Isolation)** blocks unprivileged user processes from injecting `SendInput` into elevated Administrator windows. Interact directly on the PC for UAC prompts.

---

## 5. Verification & Clean Restart

If state appears stale during development:
```bash
npm run check
npm run agent:start
```
Or restart Metro cleanly with cache reset:
```bash
npm --prefix mobile run start -- --clear
```
