# User Guide — PC Remote Connect (v1.0.0)

This guide walks through daily operation of **PC Remote Connect** once your Windows PC Agent (`npm run agent:start`) and Android app are paired.

---

## 1. Pairing & Connecting

1. **Generate QR / Code on Windows:** Open **`http://127.0.0.1:48721`** and click **Generate Pairing QR** (valid for 120 seconds, single use).
2. **Pair from Android:** Open **Pair PC** and choose **QR Code**, **Wi-Fi Manual Code**, or **Bluetooth BLE** (APK / Dev Build).
3. **Approve on Windows:** Click **Approve** in the Pending Pairing Requests card.
4. **Reconnect Later:** Simply tap your saved PC card on **Home**. `Automatic` mode connects over Wi-Fi if reachable and switches cleanly to Bluetooth BLE when configured/available.

---

## 2. Core Controllers

### Touchpad & Mouse
- **Move Pointer:** Drag anywhere inside the trackpad surface. Adjust **Speed** and **Acceleration** presets from toolbar toggles.
- **Clicks:** Single-finger tap = Left Click; two-finger tap = Right Click; dedicated **Left / Middle / Right** buttons at bottom.
- **Drag & Scroll:** Toggle **Drag Lock** (hold left button while moving) or swipe two fingers vertically/horizontally to scroll.

### Smart Keyboard & Media
- **Text Injection:** Type in the live text input box and tap **Send Text** (supports Unicode text cleanly).
- **Special Keys & Sticky Modifiers:** Tap `Ctrl`, `Alt`, `Shift`, `Win` to hold/toggle modifiers before tapping keys (`C`, `V`, `Tab`, `Esc`, `F1–F12`) or use built-in shortcuts. Held keys release automatically on disconnect.
- **Media & Volume:** Control Play/Pause, Next, Previous, Stop, Mute, and Volume Up/Down.

### Live Screen Preview (Wi-Fi Only)
1. Tap the **Screen** tab and press **Start Preview**.
2. Review the privacy reminder on both devices.
3. Tap **Quality** to switch Resolution (`Auto`, `480p`, `720p`, `1080p`), FPS (`5–30`), and Monitor index (`Display 1`, `Display 2`, ...).
4. Tap **Fullscreen** to enter landscape presentation mode. Note: preview is **view-only**.
5. Tap **Stop Preview** on Android or **Stop Sharing** in `http://127.0.0.1:48721`.

---

## 3. Additional Controllers & PC Tools (`More` Tab)

- **Voice Control:** Tap **Start Listening** (or type a manual command) and speak supported English or Amharic phrases (e.g. `"open keyboard"`, `"next slide"`, `"volume up"`, `"disconnect pc"`). Destructive `Disconnect PC` prompts for confirmation.
- **File Transfer (Wi-Fi Only):**
  - Tap **Upload File** to send a phone file (`<= 25 MiB` default) to Windows `<dataDir>/transfers`. Existing files are never overwritten.
  - Tap **Download** beside a listed PC sandbox file to retrieve it to Android cache and open/share via the system share sheet.
- **Clipboard Sync:** Enable the sync switch, then tap **Send to PC** or **Get from PC** explicitly (`<= 8,192` chars).
- **Presentation Controller:** Next/Previous slide, Start (`F5`), End (`Esc`), Black screen (`B`), plus a presenter timer.
- **Browser Controller:** Back, Forward, Refresh, Scroll Up/Down, Previous/Next Tab, New Tab, and confirmed Close Tab.
- **PC App Launcher:** Search or tap Favorites/Recents to launch allowlisted desktop apps (`allowed-apps.json`), or add/remove confirmed `.exe`/`.lnk` shortcuts.
- **Virtual Gamepad:** Switch between **Standard** and **Compact** views, tune sensitivity, and drive games using analog stick (`WASD`), D-pad (`Arrows`), and ABXY/bumper actions.
- **PC System Monitor:** View live CPU, RAM, Disk, Battery/AC, Network, Uptime, and OS telemetry; toggle **Auto-Refresh** anytime.
- **Power Management:** Lock Screen, Sleep, Restart, or Shut Down Windows (each behind a confirmation dialog).

---

## 4. Settings & Language Switching

Open **Settings** to change:
- **Language:** Instant live switch between **English (`EN`)** and **Amharic (`AM`)**.
- **Appearance:** Dark / Light / System theme.
- **Touchpad & Haptics:** Vibration feedback, tap sensitivity, and scroll direction preferences.
- **Trusted PCs:** Remove/forget stored local pairing keys.
