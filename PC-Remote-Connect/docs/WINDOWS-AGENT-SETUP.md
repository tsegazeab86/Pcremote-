# Windows PC Agent Setup Guide

The **PC Agent** runs on Windows 10/11 and acts as the encrypted local gateway between your Android controller and native Win32 APIs (`SendInput`, GDI capture, `CF_UNICODETEXT` clipboard, `ShellExecuteW`, power controls, hardware telemetry, and BLE GATT).

---

## 1. Requirements

- Windows 10 or Windows 11 (x64)
- **Node.js `>= 20.0.0`** (verify with `node -v`)
- Private Wi-Fi LAN or Mobile Hotspot connection (for Wi-Fi mode)
- Optional: Bluetooth LE adapter supporting peripheral advertising (for Bluetooth mode)

---

## 2. Installing Dependencies

Run the batch installer or manual npm commands inside `PC-Remote-Connect/`:

```bat
pc-agent\scripts\install-pc-agent.bat
```

Wait for both `@pc-remote-connect/shared` and `@pc-remote-connect/pc-agent` to finish installing (`koffi`, `sharp`, `systeminformation`, `ws`, `express`, `tweetnacl`, and optional `@stoprocent/bleno`).

---

## 3. Starting the PC Agent

Double-click `pc-agent\scripts\start-pc-agent.bat`, or run from terminal:

```bash
npm run agent:start
```

On launch, you will see:
1. Active private LAN endpoint (e.g. `ws://192.168.1.42:48720`)
2. Localhost Control Panel URL: **`http://127.0.0.1:48721`**
3. Interactive terminal shortcuts:
   - `p` — Generate a single-use Pairing QR + 8-character code (`120s` expiry)
   - `a` — Approve the pending Android pairing request
   - `d` — Deny pending pairing request
   - `b` — Start / Stop Bluetooth LE GATT server
   - `s` — Emergency Stop All active sessions
   - `t` — Toggle WebSocket server Start / Stop
   - `q` — Graceful shutdown

---

## 4. Windows Defender Firewall Configuration

When Windows Defender Firewall prompts on first run:
- **Check:** `Private networks, such as my home or work network`
- **Uncheck:** `Public networks`
- Click **Allow access** so Node.js can accept local Wi-Fi connections on TCP `48720` and respond to LAN UDP discovery on `48721`.

If manually adding a firewall rule later:
- Program: your installed `node.exe` path, OR
- Inbound TCP rule on **Local Port `48720`**, **Private profile only**.

Never forward port `48720` or `48721` on your internet router.

---

## 5. Optional Environment Variables (`pc-agent/.env.example`)

| Variable | Default | Description |
|---|---|---|
| `PC_AGENT_HOST` | Auto LAN IPv4 | Override bind host (must be private LAN IPv4 or `127.0.0.1`) |
| `PC_AGENT_PORT` | `48720` | LAN HTTP/WebSocket port |
| `PC_AGENT_ADMIN_PORT` | `48721` | Localhost-only Control UI port (`127.0.0.1` only) |
| `PC_AGENT_DATA_DIR` | `pc-agent/data` | Identity keys, trusted device list, and `allowed-apps.json` |
| `PC_AGENT_TRANSFER_DIR` | `<dataDir>/transfers` | Sandboxed Wi-Fi file transfer directory |
| `PC_AGENT_MAX_FILE_BYTES` | `26214400` (`25 MiB`) | Maximum single file upload/download limit |
| `PC_AGENT_TLS_CERT` / `_KEY` | Unset | Optional PEM certificate/key to enable `wss://` on LAN |

---

## 6. Localhost Admin UI & Privacy Controls

Open **`http://127.0.0.1:48721`** in Edge/Chrome/Firefox on the same Windows PC:
- **Generate Pairing QR** & approve/deny incoming phone pairing requests.
- **Screen Preview Privacy Monitor:** Displays live resolution/FPS/client info whenever Android views your desktop, with one-click **Stop Sharing**.
- **Active Sessions & Trusted Devices:** Disconnect individual sessions, click **Stop All Connections**, or **Revoke Trust** to permanently block a lost device.
- **Security Audit Log:** Shows connection, pairing, screen-share, and power events (never logs private typed text or secrets).

---

## 7. Notes on Standalone Windows `.exe` Packaging

No standalone `.exe` binary is shipped in v1.0.0 because native `.node` N-API addons (`koffi`, `sharp` libvips/libjpeg-turbo, `@stoprocent/bleno`) load architecture-specific dynamic binaries cleanly under Node.js 20+. Always use Node.js 20+ with `start-pc-agent.bat`.
