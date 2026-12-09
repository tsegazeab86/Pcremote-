import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import {
  ERROR_CODES,
  KEYBOARD_COMMAND_TYPES,
  MEDIA_COMMAND_TYPES,
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  computeAuthProof,
  createProtocolEnvelope,
  decryptSessionMessage,
  deriveSessionKey,
  deriveSharedSecret,
  encodeBase64,
  encryptSessionMessage,
  generateIdentityKeyPair,
  randomBytes,
  validateDiscoveryBeacon,
  validatePCInfo,
  verifyAuthProof,
} from '@pc-remote-connect/shared';
import { createPCWebSocketServer } from '../src/server/WebSocketServer.js';
import { createAdminControlServer } from '../src/server/AdminControlServer.js';
import { createWindowsInputDriver } from '../src/controllers/WindowsInputDriver.js';
import { DeviceRegistry } from '../src/security/DeviceRegistry.js';
import { AppLauncherController } from '../src/controllers/AppLauncherController.js';
import { RateLimiter } from '../src/security/RateLimiter.js';
import { clearSecurityEvents, getRecentSecurityEvents } from '../src/utils/logger.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-agent-sec-'));
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.on('message', (data) => {
      const parsed = JSON.parse(data.toString('utf8'));
      if (waiters.length > 0) {
        const next = waiters.shift();
        next.resolve(parsed);
      } else {
        queue.push(parsed);
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        nextMessage(timeoutMs = 8000) {
          if (queue.length > 0) {
            return Promise.resolve(queue.shift());
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('WS message timeout')), timeoutMs);
            waiters.push({
              resolve(msg) {
                clearTimeout(timer);
                res(msg);
              },
            });
          });
        },
        close() {
          return new Promise((res) => {
            if (ws.readyState === WebSocket.CLOSED) return res();
            ws.once('close', () => res());
            ws.close();
          });
        },
      });
    });

    ws.once('error', reject);
  });
}

test('PC Agent start/stop, discovery beacon, pre-auth rejection, malformed/unbounded input rejection', async () => {
  const dataDir = createTempDir();
  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    inputDriver: createWindowsInputDriver({ sendInputs: (inputs) => inputs.length }),
  });

  try {
    const started = await server.start();
    const discoverRes = await fetch(`http://127.0.0.1:${started.port}/discover`, {
      headers: { Connection: 'close' },
    });
    assert.equal(discoverRes.status, 200);
    const beacon = await discoverRes.json();
    assert.equal(validateDiscoveryBeacon(beacon).success, true);
    assert.equal(beacon.availability, 'ready');

    const client = await connectWs(`ws://127.0.0.1:${started.port}`);
    try {
      // Unauthenticated command must be blocked
      client.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.MOUSE_MOVE, {
            type: MOUSE_COMMAND_TYPES.MOVE,
            payload: { deltaX: 5, deltaY: 5 },
          })
        )
      );
      const unauthReply = await client.nextMessage();
      assert.equal(unauthReply.type, MESSAGE_TYPES.ERROR);
      assert.equal(unauthReply.payload.code, ERROR_CODES.UNAUTHORIZED);

      // Malformed JSON rejected safely without crashing
      client.ws.send('{broken_json');
      const malformedReply = await client.nextMessage();
      assert.equal(malformedReply.type, MESSAGE_TYPES.ERROR);
      assert.equal(malformedReply.payload.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

      // Unknown protocol message type rejected
      client.ws.send(
        JSON.stringify({
          version: PROTOCOL_VERSION,
          id: 'bad-msg-id',
          type: 'SHELL_EXECUTE',
          timestamp: new Date().toISOString(),
          payload: { cmd: 'calc.exe' },
        })
      );
      const unknownReply = await client.nextMessage();
      assert.equal(unknownReply.type, MESSAGE_TYPES.ERROR);
      assert.equal(unknownReply.payload.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);
    } finally {
      await client.close();
    }
  } finally {
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Full QR pairing, single-use replay rejection, expiry, rate limiting, E2EE control & revocation', async () => {
  clearSecurityEvents();
  const dataDir = createTempDir();
  const capturedInputs = [];
  const mockDriver = createWindowsInputDriver({
    sendInputs: (inputs) => {
      capturedInputs.push(...inputs);
      return inputs.length;
    },
  });

  const rateLimiter = new RateLimiter();
  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    pairingTtlMs: 30000,
    pairingRateLimitMax: 4,
    rateLimiter,
    inputDriver: mockDriver,
  });

  try {
    const { port } = await server.start();
    const pairingState = await server.pairingManager.startPairing();
    const activePairing = pairingState.activePairing;
    assert.ok(activePairing?.pairingCode);
    assert.ok(activePairing?.qrDataUrl.startsWith('data:image/png;base64,'));
    assert.ok(activePairing?.qrTerminal.length > 0);

    const phoneKeys = generateIdentityKeyPair();
    const phoneDeviceId = 'android-test-pixel';
    const clientNonce = encodeBase64(randomBytes(24));

    // Wrong pairing code rejected & eventually rate-limited
    const badClient = await connectWs(`ws://127.0.0.1:${port}`);
    try {
      for (let i = 0; i < 4; i += 1) {
        badClient.ws.send(
          JSON.stringify(
            createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
              deviceId: 'attacker-phone',
              deviceName: 'Attacker',
              clientPublicKey: generateIdentityKeyPair().publicKey,
              clientNonce: encodeBase64(randomBytes(24)),
              pairingCode: 'WRONG123',
            })
          )
        );
        const rej = await badClient.nextMessage();
        assert.equal(rej.type, MESSAGE_TYPES.PAIR_REJECT);
        assert.equal(rej.payload.code, ERROR_CODES.PAIRING_REJECTED);
      }

      // 5th attempt from same IP hits rate limit
      badClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
            deviceId: 'attacker-phone',
            deviceName: 'Attacker',
            clientPublicKey: generateIdentityKeyPair().publicKey,
            clientNonce: encodeBase64(randomBytes(24)),
            pairingCode: 'WRONG123',
          })
        )
      );
      const rateLimited = await badClient.nextMessage();
      assert.equal(rateLimited.type, MESSAGE_TYPES.PAIR_REJECT);
      assert.equal(rateLimited.payload.code, ERROR_CODES.RATE_LIMITED);
    } finally {
      await badClient.close();
    }

    // Clear rate limit bucket for localhost before legitimate QR pairing test
    rateLimiter.reset('pair:127.0.0.1');

    // Legitimate phone submits QR pairing request
    const phoneClient = await connectWs(`ws://127.0.0.1:${port}`);
    let sessionKey;
    let outboundSeq = 0;
    let inboundSeq = 0;

    try {
      phoneClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
            deviceId: phoneDeviceId,
            deviceName: 'Pixel 9 Pro',
            clientPublicKey: phoneKeys.publicKey,
            clientNonce,
            pairingId: activePairing.pairingId,
            pairingCode: activePairing.pairingCode,
          })
        )
      );

      const pendingMsg = await phoneClient.nextMessage();
      assert.equal(pendingMsg.type, MESSAGE_TYPES.PAIR_PENDING);

      // Must NOT trust phone yet until PC owner explicitly approves
      assert.equal(Boolean(server.deviceRegistry.getTrustedDevice(phoneDeviceId)), false);

      const snapshot = server.getStateSnapshot();
      assert.equal(snapshot.pairing.pendingRequests.length, 1);
      const reqId = snapshot.pairing.pendingRequests[0].requestId;

      const approval = server.pairingManager.approvePendingRequest(reqId);
      assert.equal(approval.ok, true);
      assert.equal(Boolean(server.deviceRegistry.getTrustedDevice(phoneDeviceId)), true);

      const approvedMsg = await phoneClient.nextMessage();
      assert.equal(approvedMsg.type, MESSAGE_TYPES.PAIR_APPROVE);
      const { pcIdentity, serverNonce, serverProof, pcInfo } = approvedMsg.payload;
      assert.equal(validatePCInfo(pcInfo).success, true);

      const sharedSecret = deriveSharedSecret(pcIdentity.pcPublicKey, phoneKeys.secretKey);
      sessionKey = deriveSessionKey(
        sharedSecret,
        clientNonce,
        serverNonce,
        activePairing.pairingId
      );
      assert.equal(verifyAuthProof(sessionKey, 'server', clientNonce, serverProof), true);

      // Single-use pairing code cannot be reused after approval
      phoneClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.MOUSE_MOVE, {
            type: MOUSE_COMMAND_TYPES.MOVE,
            payload: { deltaX: 5, deltaY: 5 },
          })
        )
      );
      // Unencrypted command on authenticated socket MUST be rejected with encrypted error
      const plaintextRejectEnc = await phoneClient.nextMessage();
      assert.equal(plaintextRejectEnc.type, MESSAGE_TYPES.ENCRYPTED_ENVELOPE);
      const plaintextReject = decryptSessionMessage(
        sessionKey,
        plaintextRejectEnc.payload,
        inboundSeq
      );
      assert.equal(plaintextReject.ok, true);
      inboundSeq = plaintextReject.seq;
      assert.equal(plaintextReject.data.type, MESSAGE_TYPES.ERROR);
      assert.equal(plaintextReject.data.payload.code, ERROR_CODES.UNAUTHORIZED);

      // Send valid encrypted mouse, keyboard (private text!), and media commands
      const secretNoteText = 'SuperSecretPassphrase99!';
      const commandsToSend = [
        {
          msgType: MESSAGE_TYPES.MOUSE_MOVE,
          cmd: { type: MOUSE_COMMAND_TYPES.MOVE, payload: { deltaX: 12, deltaY: -8 } },
        },
        {
          msgType: MESSAGE_TYPES.KEY_TEXT,
          cmd: { type: KEYBOARD_COMMAND_TYPES.TEXT, payload: { text: secretNoteText } },
        },
        {
          msgType: MESSAGE_TYPES.MEDIA_COMMAND,
          cmd: { type: MEDIA_COMMAND_TYPES.TOGGLE, payload: {} },
        },
      ];

      for (const item of commandsToSend) {
        outboundSeq += 1;
        const inner = createProtocolEnvelope(item.msgType, item.cmd);
        const enc = encryptSessionMessage(sessionKey, outboundSeq, inner);
        phoneClient.ws.send(JSON.stringify(createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, enc)));
        const ackEnc = await phoneClient.nextMessage();
        assert.equal(ackEnc.type, MESSAGE_TYPES.ENCRYPTED_ENVELOPE);
        const ack = decryptSessionMessage(sessionKey, ackEnc.payload, inboundSeq);
        assert.equal(ack.ok, true);
        inboundSeq = ack.seq;
        assert.equal(ack.data.type, MESSAGE_TYPES.COMMAND_RESULT);
        assert.equal(ack.data.payload.ok, true);
      }

      // Verify mock Windows driver received real SendInput structs (mouse + UTF-16 chars + media VK)
      assert.ok(capturedInputs.length >= 1 + secretNoteText.length * 2 + 2);

      // Verify private typed text, pairing code, and secret keys NEVER leak into security logs
      const serializedLogs = JSON.stringify(getRecentSecurityEvents(50));
      assert.equal(serializedLogs.includes(secretNoteText), false);
      assert.equal(serializedLogs.includes(activePairing.pairingCode), false);

      // Sending an invalid encrypted command payload (shell exec disguised) is rejected
      outboundSeq += 1;
      const badInner = createProtocolEnvelope(MESSAGE_TYPES.KEY_PRESS, {
        type: 'keyboard.runShell',
        payload: { cmd: 'powershell.exe' },
      });
      phoneClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(
            MESSAGE_TYPES.ENCRYPTED_ENVELOPE,
            encryptSessionMessage(sessionKey, outboundSeq, badInner)
          )
        )
      );
      const badCmdAckEnc = await phoneClient.nextMessage();
      const badCmdAck = decryptSessionMessage(sessionKey, badCmdAckEnc.payload, inboundSeq);
      inboundSeq = badCmdAck.seq;
      assert.equal(badCmdAck.data.payload.ok, false);
      assert.equal(badCmdAck.data.payload.code, ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE);
    } finally {
      await phoneClient.close();
    }

    // Attempt replay of already-used pairingId must fail
    const replayClient = await connectWs(`ws://127.0.0.1:${port}`);
    try {
      replayClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
            deviceId: 'other-phone',
            deviceName: 'Other',
            clientPublicKey: generateIdentityKeyPair().publicKey,
            clientNonce: encodeBase64(randomBytes(24)),
            pairingId: activePairing.pairingId,
            pairingCode: activePairing.pairingCode,
          })
        )
      );
      const replayRejected = await replayClient.nextMessage();
      assert.equal(replayRejected.type, MESSAGE_TYPES.PAIR_REJECT);
      assert.equal(replayRejected.payload.code, ERROR_CODES.PAIRING_EXPIRED);
    } finally {
      await replayClient.close();
    }

    // Paired phone reconnects via AUTH_SESSION challenge-response, then gets revoked
    const reconnectClient = await connectWs(`ws://127.0.0.1:${port}`);
    try {
      const reconNonce = encodeBase64(randomBytes(24));
      reconnectClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
            step: 'init',
            deviceId: phoneDeviceId,
            clientNonce: reconNonce,
          })
        )
      );
      const challengeMsg = await reconnectClient.nextMessage();
      assert.equal(challengeMsg.type, MESSAGE_TYPES.PAIR_CHALLENGE);
      const { challengeId, serverNonce: sNonce2, pcPublicKey: pcPub2 } = challengeMsg.payload;
      const ss2 = deriveSharedSecret(pcPub2, phoneKeys.secretKey);
      const sk2 = deriveSessionKey(ss2, reconNonce, sNonce2, challengeId);
      const proof2 = computeAuthProof(sk2, 'client', sNonce2);

      reconnectClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
            step: 'prove',
            deviceId: phoneDeviceId,
            challengeId,
            proof: proof2,
          })
        )
      );
      const readyMsg = await reconnectClient.nextMessage();
      assert.equal(readyMsg.type, MESSAGE_TYPES.SESSION_READY);
      assert.equal(verifyAuthProof(sk2, 'server', reconNonce, readyMsg.payload.serverProof), true);

      // Emergency stopAllConnections immediately emits AUTH_REVOKE & closes socket
      const stoppedCount = server.stopAllConnections('test_emergency_stop');
      assert.equal(stoppedCount, 1);
      const revokeMsg = await reconnectClient.nextMessage();
      assert.equal(revokeMsg.type, MESSAGE_TYPES.AUTH_REVOKE);
    } finally {
      await reconnectClient.close();
    }

    // Revoking device permanently blocks future AUTH_SESSION reconnects
    assert.equal(server.deviceRegistry.revokeDevice(phoneDeviceId), true);
    const revokedClient = await connectWs(`ws://127.0.0.1:${port}`);
    try {
      revokedClient.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.AUTH_SESSION, {
            step: 'init',
            deviceId: phoneDeviceId,
            clientNonce: encodeBase64(randomBytes(24)),
          })
        )
      );
      const errMsg = await revokedClient.nextMessage();
      assert.equal(errMsg.type, MESSAGE_TYPES.ERROR);
      assert.equal(errMsg.payload.code, ERROR_CODES.PAIRING_REQUIRED);
    } finally {
      await revokedClient.close();
    }
  } finally {
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Expired pairing code is rejected', async () => {
  const dataDir = createTempDir();
  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    pairingTtlMs: 150,
  });

  try {
    const { port } = await server.start();
    const { activePairing } = await server.pairingManager.startPairing();
    assert.ok(activePairing?.pairingId);
    await new Promise((r) => setTimeout(r, 180));

    const client = await connectWs(`ws://127.0.0.1:${port}`);
    try {
      client.ws.send(
        JSON.stringify(
          createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
            deviceId: 'android-exp',
            deviceName: 'Phone',
            clientPublicKey: generateIdentityKeyPair().publicKey,
            clientNonce: encodeBase64(randomBytes(24)),
            pairingId: activePairing.pairingId,
            pairingCode: activePairing.pairingCode,
          })
        )
      );
      const rejected = await client.nextMessage();
      assert.equal(rejected.type, MESSAGE_TYPES.PAIR_REJECT);
      assert.equal(rejected.payload.code, ERROR_CODES.PAIRING_EXPIRED);
    } finally {
      await client.close();
    }
  } finally {
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Localhost AdminControlServer enforces Host check + CSRF token and controls agent', async () => {
  const dataDir = createTempDir();
  const agentServer = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
  });
  const adminServer = createAdminControlServer(agentServer);

  try {
    await agentServer.start();
    const { url } = await adminServer.start();

    // Missing CSRF header blocked on POST
    const noCsrfRes = await fetch(`${url}/api/pairing/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify({}),
    });
    assert.equal(noCsrfRes.status, 403);

    // Cross-origin Origin header blocked on POST even with localhost Host
    const crossOriginRes = await fetch(`${url}/api/pairing/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
        Connection: 'close',
      },
      body: JSON.stringify({}),
    });
    assert.equal(crossOriginRes.status, 403);

    // Fetch HTML to obtain per-process CSRF token and verify hardening headers
    const htmlRes = await fetch(`${url}/`, { headers: { Connection: 'close' } });
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(htmlRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
    const html = await htmlRes.text();
    const tokenMatch = html.match(/const CSRF_TOKEN = "([a-f0-9]+)";/);
    assert.ok(tokenMatch?.[1]);
    const csrfToken = tokenMatch[1];

    // Valid CSRF token starts pairing cleanly
    const startPairRes = await fetch(`${url}/api/pairing/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-CSRF': csrfToken,
        Connection: 'close',
      },
      body: JSON.stringify({}),
    });
    assert.equal(startPairRes.status, 200);
    const startPairJson = await startPairRes.json();
    assert.equal(startPairJson.ok, true);
    assert.equal(startPairJson.pairing.pairingActive, true);
  } finally {
    await adminServer.stop();
    await agentServer.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Stage 13: Rejects incompatible MAJOR protocol versions cleanly and recovers corrupted registry/allowlist from .bak', async () => {
  const dataDir = createTempDir();
  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
  });

  try {
    const started = await server.start();
    const healthRes = await fetch(`http://127.0.0.1:${started.port}/health`, {
      headers: { Connection: 'close' },
    });
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.ok(Array.isArray(health.capabilities));
    assert.ok(health.minSupportedProtocolVersion);

    const client = await connectWs(`ws://127.0.0.1:${started.port}`);
    try {
      client.ws.send(
        JSON.stringify({
          version: '2.0.0',
          id: 'ver-mismatch-1',
          type: MESSAGE_TYPES.PING,
          timestamp: new Date().toISOString(),
          payload: {},
        })
      );
      const reply = await client.nextMessage();
      assert.equal(reply.type, MESSAGE_TYPES.ERROR);
      assert.equal(reply.payload.code, ERROR_CODES.UNSUPPORTED_PROTOCOL_VERSION);
    } finally {
      await client.close();
    }
  } finally {
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  // Test DeviceRegistry legacy migration & .bak corruption recovery
  const regDir = createTempDir();
  try {
    const legacyList = [
      {
        deviceId: 'android-legacy-1',
        deviceName: 'Legacy Pixel',
        clientPublicKey: generateIdentityKeyPair().publicKey,
        pairedAt: '2026-01-01T00:00:00.000Z',
        lastSeenAt: '2026-01-02T00:00:00.000Z',
        revoked: false,
      },
    ];
    fs.writeFileSync(path.join(regDir, 'trusted-devices.json'), JSON.stringify(legacyList), 'utf8');

    const reg1 = new DeviceRegistry(regDir);
    assert.equal(reg1.listTrustedDevices().length, 1);

    // Second save creates .bak, then corrupt primary file
    reg1.touchDevice('android-legacy-1');
    assert.equal(fs.existsSync(path.join(regDir, 'trusted-devices.json.bak')), true);
    fs.writeFileSync(path.join(regDir, 'trusted-devices.json'), '{corrupted-json!!!', 'utf8');

    const reg2 = new DeviceRegistry(regDir);
    assert.equal(reg2.listTrustedDevices().length, 1);
    assert.equal(reg2.listTrustedDevices()[0].deviceName, 'Legacy Pixel');
  } finally {
    fs.rmSync(regDir, { recursive: true, force: true });
  }

  // Test AppLauncherController .bak corruption recovery preserving custom shortcuts
  const appDir = createTempDir();
  try {
    const launcher1 = new AppLauncherController({ dataDir: appDir });
    const added = launcher1.execute({
      type: 'launcher.addShortcut',
      payload: {
        name: 'Custom Editor',
        executablePath: 'C:\\Tools\\editor.exe',
        confirmExplicit: true,
      },
    });
    assert.equal(added.ok, true);
    assert.equal(fs.existsSync(path.join(appDir, 'allowed-apps.json.bak')), true);

    fs.writeFileSync(path.join(appDir, 'allowed-apps.json'), '{{broken-apps-file', 'utf8');
    const launcher2 = new AppLauncherController({ dataDir: appDir });
    assert.ok(launcher2.listApps().some((a) => a.name === 'Custom Editor'));
  } finally {
    fs.rmSync(appDir, { recursive: true, force: true });
  }
});
