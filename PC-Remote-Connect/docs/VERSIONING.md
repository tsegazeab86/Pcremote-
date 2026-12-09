# PC Remote Connect — Versioning & Protocol Strategy

## 1. Semantic Versioning Policy (`MAJOR.MINOR.PATCH`)

All packages (`package.json`, `shared/package.json`, `pc-agent/package.json`, `mobile/package.json`, `mobile/app.json`) release together under a synchronized `MAJOR.MINOR.PATCH` version defined in `shared/protocols/versioning.js` (`APP_RELEASE_VERSION`, currently `1.0.0`) alongside Android `expo.android.versionCode` (`1`).

- **`MAJOR` (`X.0.0`):** Breaking protocol changes (auth proof format, encryption envelope cipher/header changes, incompatible WebSocket binary framing, or removed controller commands). Incompatible MAJOR versions are explicitly refused at discovery and handshake layers with `UNSUPPORTED_PROTOCOL_VERSION`.
- **`MINOR` (`1.Y.0`):** Backward-compatible capabilities, optional message fields, new controller modules, or UI enhancements. Same-MAJOR peers (`1.x` <-> `1.y`) connect and negotiate overlapping capabilities via `PROTOCOL_CAPABILITIES`.
- **`PATCH` (`1.0.Z`):** Security hardening, bug fixes, dependency patches, translation updates, and crash-recovery improvements. Fully compatible with all peers sharing the same MAJOR protocol.

## 2. Protocol Negotiation Mechanics

Defined in `shared/protocols/versioning.js` and enforced across both runtimes:

1. **Advertisement (`/discover` and `/health`):**
   - PC Agent publishes `protocolVersion`, `minSupportedProtocolVersion`, `agentVersion`, and `capabilities`.
2. **Pre-Connect Check (`mobile/services/connection/WiFiDiscovery.js` & `WiFiTransport.js`):**
   - `isProtocolCompatible(remoteProtocolVersion, localProtocolVersion)` checks SemVer compliance before initiating pairing or authentication.
   - If `remote.major > local.major`, Android aborts cleanly with `dashboard.errors.protocolUpgradeMobile` (`UNSUPPORTED_PROTOCOL_VERSION`).
   - If `remote.major < local.major` or `< MIN_SUPPORTED_PROTOCOL_VERSION`, Android aborts with `dashboard.errors.protocolUpgradeAgent`.
   - Saved `trustedPC` credentials are never wiped on a version mismatch so reconnecting after upgrading succeeds immediately.
3. **Server-Side Enforcement (`pc-agent/src/protocols/MessageValidator.js`):**
   - Every incoming WebSocket frame is checked with `isProtocolCompatible(parsed.version, PROTOCOL_VERSION)`.
   - Mismatched MAJOR envelopes return structured `ERROR` (`ERR_UNSUPPORTED_PROTOCOL_VERSION`) and reject silently-broken control attempts.
4. **Capability Negotiation (`negotiateCapabilities`):**
   - Intersects remote and local capability arrays while defaulting safely to `1.0.0` baselines when communicating with older same-MAJOR peers.

## 3. Synchronization Checklist When Bumping Versions

Update all synchronized targets and run `npm run check:maintenance` afterward:

1. Root `package.json` (`version`)
2. `shared/package.json` (`version`)
3. `shared/protocols/protocol.js` (`PROTOCOL_VERSION` if protocol changes)
4. `shared/protocols/versioning.js` (`APP_RELEASE_VERSION`, `MIN_SUPPORTED_PROTOCOL_VERSION`)
5. `pc-agent/package.json` (`version`) and `pc-agent/src/server/ServerConfig.js` (`agentVersion` default)
6. `pc-agent/src/server/healthServer.js` (`agentVersion` fallback)
7. `mobile/package.json` (`version`) and `mobile/app.json` (`expo.version` and monotonically incrementing integer `expo.android.versionCode`)
