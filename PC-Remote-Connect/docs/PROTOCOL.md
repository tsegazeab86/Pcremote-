# PC Remote Connect — Shared Protocol (`v1.0.0`)

## Overview

The `@pc-remote-connect/shared` package defines the single source of truth for communication between the Android mobile app (`mobile/`) and the Windows PC Agent (`pc-agent/`).

## Protocol Constants

- **Protocol Version:** `1.0.0`
- **Default Wi-Fi Port:** `48720`
- **Default Local Health Host:** `127.0.0.1`

## Connection Lifecycle States (`CONNECTION_STATUS`)

- `DISCONNECTED`
- `DISCOVERING`
- `PAIRING`
- `CONNECTING`
- `AUTHENTICATING`
- `CONNECTED`
- `RECONNECTING`
- `FAILED`

## Message Envelope Format

Every protocol message uses `createProtocolEnvelope(type, payload, meta)` and is validated at runtime via `MessageEnvelopeSchema` (Zod):

```json
{
  "version": "1.0.0",
  "id": "1733470000000-ab12cd34",
  "type": "SYSTEM_PING",
  "timestamp": "2026-12-06T08:00:00.000Z",
  "payload": {}
}
```

Unlisted message types (such as arbitrary shell execution) are strictly rejected by `MessageEnvelopeSchema`.

## Health Check Contract (`GET /health`)

In Stage 2/3, `pc-agent` binds strictly to `127.0.0.1` and exposes only `GET /health`, validated by `HealthResponseSchema`:

- `controlEnabled` is explicitly `false`.
- `supportedTransports` is `[]` until Wi-Fi WebSocket (Stage 7) and Bluetooth (Stage 8) are implemented and verified.
