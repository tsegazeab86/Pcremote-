# PC Remote Connect — Privacy-Safe Bug Reporting & Diagnostics Guide

## 1. Zero-Leakage Diagnostic Policy

PC Remote Connect never sends silent crash telemetry or background usage analytics. Diagnostics are generated **locally in memory only** (`DiagnosticService.js`) and exported **only when explicitly opened and copied by the user** from **More -> Settings -> Diagnostics & Bug Reporting**.

### Strictly Excluded / Redacted Data
`sanitizeDiagnosticMetadata()` automatically redacts:
- Passwords, PINs, secret keys, public/private session keys, auth nonces, and proof strings
- Pairing codes and QR payloads
- Clipboard contents (`clipboardText` / `clipboardData`)
- Live screen preview image buffers or video frames
- Private file transfer payloads, base64 contents, or file URIs
- Full local IPv4 addresses (host octet masked as `xxx`, e.g., `192.168.1.xxx`) and any raw token blobs (`>= 36` token-like characters)

## 2. How to Generate a Bug Report (Android)

1. Open **More -> Settings**.
2. Scroll to **Diagnostics & Bug Reporting** and tap **Create Bug Report**.
3. Optionally enter short non-sensitive **Steps to Reproduce**.
4. Review the **Sanitized Diagnostic JSON Preview** directly on screen to verify zero private text appears.
5. Tap **Copy Sanitized Report** and paste it into your support issue alongside PC Agent console/error category details if relevant.

## 3. Crash Recovery Safeguards

- **Android React UI (`AppErrorBoundary.jsx`):** Catches unexpected UI render exceptions, records only the sanitized error class name (`errorName`), safely disconnects active sockets, preserves saved paired PCs, and presents a one-tap **Reload Screen Safely** screen.
- **Windows PC Agent (`pc-agent/src/index.js`):** Registers idempotent `SIGINT`, `SIGTERM`, `uncaughtException`, and `unhandledRejection` teardown handlers so screen capture streams, WebSocket sessions, and Win32 handles close cleanly without leaving orphan listeners or corrupted config files.
