import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { WebSocket } from 'ws';
import {
  BLE_ADAPTER_STATES,
  BLE_COMMAND_CHAR_UUID,
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_RESPONSE_CHAR_UUID,
  BleFrameReassembler,
  ERROR_CODES,
  MESSAGE_TYPES,
  SCREEN_COMMAND_TYPES,
  SCREEN_ENCODINGS,
  SCREEN_MAX_FRAME_BYTES,
  SCREEN_STREAM_STATES,
  computeScaledDimensions,
  createProtocolEnvelope,
  decodeEncryptedScreenFrame,
  decryptSessionMessage,
  deriveSessionKey,
  deriveSharedSecret,
  encodeBase64,
  encryptSessionMessage,
  fragmentBlePayload,
  generateIdentityKeyPair,
  isBinaryScreenFrame,
  randomBytes,
} from '@pc-remote-connect/shared';
import { ScreenEncoder } from '../src/screen/ScreenEncoder.js';
import { ScreenCaptureService } from '../src/screen/ScreenCaptureService.js';
import { createPCWebSocketServer } from '../src/server/WebSocketServer.js';
import { createAdminControlServer } from '../src/server/AdminControlServer.js';
import { createPCBluetoothServer } from '../src/transports/BluetoothServer.js';
import { createWindowsInputDriver } from '../src/controllers/WindowsInputDriver.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-screen-agent-'));
}

function makeTestRgba(width, height, r = 40, g = 130, b = 220) {
  const buf = Buffer.allocUnsafe(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }
  return buf;
}

function createTestCaptureDriver() {
  let dynamicDisplay0Size = { width: 1920, height: 1080 };
  let releaseCalls = 0;
  let capturedCount = 0;

  return {
    setDisplay0Resolution(width, height) {
      dynamicDisplay0Size = { width, height };
    },
    getReleaseCalls() {
      return releaseCalls;
    },
    getCapturedCount() {
      return capturedCount;
    },
    isSupported: () => true,
    listDisplays: () => [
      {
        index: 0,
        id: 'DISPLAY1',
        name: 'Primary Monitor',
        width: dynamicDisplay0Size.width,
        height: dynamicDisplay0Size.height,
        x: 0,
        y: 0,
        isPrimary: true,
      },
      {
        index: 1,
        id: 'DISPLAY2',
        name: 'Secondary 2K Monitor',
        width: 2560,
        height: 1440,
        x: dynamicDisplay0Size.width,
        y: 0,
        isPrimary: false,
      },
    ],
    captureFrame: async ({ displayIndex = 0, maxWidth = 1280, maxHeight = 720 }) => {
      capturedCount += 1;
      const src =
        displayIndex === 1
          ? { width: 2560, height: 1440, r: 16, g: 185, b: 129 }
          : { width: dynamicDisplay0Size.width, height: dynamicDisplay0Size.height, r: 59, g: 130, b: 246 };
      const { width, height } = computeScaledDimensions(src.width, src.height, maxWidth, maxHeight);
      return {
        ok: true,
        displayIndex,
        sourceWidth: src.width,
        sourceHeight: src.height,
        width,
        height,
        channels: 4,
        rawRgba: makeTestRgba(width, height, src.r, src.g, src.b),
        capturedAtMs: Date.now(),
      };
    },
    releaseResources: () => {
      releaseCalls += 1;
    },
  };
}

function waitForCondition(predicate, timeoutMs = 5000, description = 'condition') {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      try {
        const result = predicate();
        if (result) return resolve(result);
      } catch (err) {
        return reject(err);
      }
      if (Date.now() - startedAt >= timeoutMs) {
        return reject(new Error(`Timed out waiting for ${description} after ${timeoutMs}ms`));
      }
      setTimeout(check, 15);
    };
    check();
  });
}

async function openAndPairWifiSocket({ server, port, deviceId, deviceName }) {
  const { activePairing } = await server.pairingManager.startPairing();
  const keys = generateIdentityKeyPair();
  const clientNonce = encodeBase64(randomBytes(24));

  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });

  const textMessages = [];
  const binaryFrames = [];

  ws.on('message', (data, isBinary) => {
    if (isBinary || isBinaryScreenFrame(data)) {
      binaryFrames.push(new Uint8Array(data));
      return;
    }
    textMessages.push(JSON.parse(Buffer.from(data).toString('utf8')));
  });

  ws.send(
    JSON.stringify(
      createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId,
        deviceName,
        clientPublicKey: keys.publicKey,
        clientNonce,
        pairingCode: activePairing.pairingCode,
      })
    )
  );

  const pendingReq = await waitForCondition(
    () => server.getStateSnapshot().pairing.pendingRequests.find((p) => p.deviceId === deviceId),
    3000,
    'pending pairing request'
  );
  server.pairingManager.approvePendingRequest(pendingReq.requestId);

  const approveMsg = await waitForCondition(
    () => textMessages.find((m) => m.type === MESSAGE_TYPES.PAIR_APPROVE),
    3000,
    'PAIR_APPROVE'
  );

  const sharedSecret = deriveSharedSecret(approveMsg.payload.pcIdentity.pcPublicKey, keys.secretKey);
  const sessionKey = deriveSessionKey(
    sharedSecret,
    clientNonce,
    approveMsg.payload.serverNonce,
    approveMsg.payload.pairingId
  );

  let outSeq = 1;
  return {
    ws,
    sessionKey,
    textMessages,
    binaryFrames,
    sendEncrypted(type, payload) {
      const inner = createProtocolEnvelope(type, payload);
      const enc = encryptSessionMessage(sessionKey, outSeq++, inner);
      ws.send(JSON.stringify(createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, enc)));
    },
    decryptAllTextEnvelopes() {
      const decoded = [];
      for (const m of textMessages) {
        if (m.type === MESSAGE_TYPES.ENCRYPTED_ENVELOPE) {
          const dec = decryptSessionMessage(sessionKey, m.payload, 0);
          if (dec.ok) decoded.push(dec.data);
        }
      }
      return decoded;
    },
  };
}

test('ScreenEncoder uses sharp to produce real JPEG/WebP frames and enforces concurrency & byte caps', async () => {
  const encoder = new ScreenEncoder();
  const rgba = makeTestRgba(320, 180);

  const jpegRes = await encoder.encodeFrame({
    rawRgba: rgba,
    width: 320,
    height: 180,
    encoding: SCREEN_ENCODINGS.JPEG,
    quality: 68,
  });
  assert.equal(jpegRes.ok, true);
  assert.equal(jpegRes.frameBytes[0], 0xff);
  assert.equal(jpegRes.frameBytes[1], 0xd8); // Real JPEG SOI marker

  const webpRes = await encoder.encodeFrame({
    rawRgba: rgba,
    width: 320,
    height: 180,
    encoding: SCREEN_ENCODINGS.WEBP,
    quality: 65,
  });
  assert.equal(webpRes.ok, true);
  assert.equal(webpRes.frameBytes.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(webpRes.frameBytes.subarray(8, 12).toString('ascii'), 'WEBP');

  // Concurrency guard rejects overlapping encode calls cleanly
  const slowEncoder = new ScreenEncoder({
    encodeFrame: () => new Promise((r) => setTimeout(() => r(Buffer.from([0xff, 0xd8])), 50)),
  });
  const firstCall = slowEncoder.encodeFrame({ rawRgba: rgba, width: 320, height: 180 });
  assert.equal(slowEncoder.isBusy(), true);
  const droppedCall = await slowEncoder.encodeFrame({ rawRgba: rgba, width: 320, height: 180 });
  assert.equal(droppedCall.ok, false);
  assert.equal(droppedCall.dropped, true);
  await firstCall;

  // Over-sized compressed buffer rejected cleanly
  const oversizedRes = await encoder.encodeFrame({
    encodedBytes: Buffer.alloc(SCREEN_MAX_FRAME_BYTES + 8, 1),
    width: 320,
    height: 180,
  });
  assert.equal(oversizedRes.ok, false);
  assert.equal(oversizedRes.code, ERROR_CODES.MESSAGE_TOO_LARGE);
});

test('ScreenCaptureService gracefully reports unavailable capture on non-Windows host without driver', async () => {
  const svc = new ScreenCaptureService({ platform: 'linux' });
  const caps = svc.getCapabilities();
  assert.equal(caps.supported, false);
  const frame = await svc.captureFrame();
  assert.equal(frame.ok, false);
  assert.equal(frame.code, ERROR_CODES.SCREEN_CAPTURE_UNAVAILABLE);
});

test('PC Agent screen streaming enforces auth, Wi-Fi only, single stream, live configure, resolution changes, PC Stop Sharing, and cleanup', async () => {
  const dataDir = createTempDir();
  const captureDriver = createTestCaptureDriver();

  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    screenPlatform: 'win32',
    screenCaptureDriver: captureDriver,
    inputDriver: createWindowsInputDriver({ sendInputs: () => 0 }),
  });

  // Minimal Bleno peripheral instance to verify BLE screen.start rejection
  class MockChar {
    constructor(opts) {
      Object.assign(this, opts);
    }
  }
  MockChar.RESULT_SUCCESS = 0;
  const mockBleno = new EventEmitter();
  mockBleno.state = BLE_ADAPTER_STATES.POWERED_ON;
  mockBleno.Characteristic = MockChar;
  mockBleno.PrimaryService = class {
    constructor(opts) {
      Object.assign(this, opts);
    }
  };
  mockBleno.services = [];
  mockBleno.setServices = (svcs, cb) => {
    mockBleno.services = svcs;
    cb?.(null);
  };
  mockBleno.startAdvertising = (_n, _u, cb) => cb?.(null);
  mockBleno.stopAdvertising = (cb) => cb?.(null);
  mockBleno.disconnect = () => {};

  const bleServer = createPCBluetoothServer({
    agentServer: server,
    adapterOptions: { blenoInstance: mockBleno },
  });
  server.attachBluetoothServer(bleServer);

  const adminServer = createAdminControlServer(server, bleServer);

  let client1 = null;
  let client2 = null;
  let preAuthWs = null;

  try {
    const { port } = await server.start();
    await bleServer.start();
    const adminInfo = await adminServer.start();

    // 1. Pre-auth client CANNOT start screen preview
    preAuthWs = new WebSocket(`ws://127.0.0.1:${port}`);
    await new Promise((r) => preAuthWs.once('open', r));
    const preAuthReplies = [];
    preAuthWs.on('message', (raw) => preAuthReplies.push(JSON.parse(raw.toString())));
    preAuthWs.send(
      JSON.stringify(
        createProtocolEnvelope(MESSAGE_TYPES.SCREEN_CONTROL, {
          type: SCREEN_COMMAND_TYPES.START,
          payload: {},
        })
      )
    );
    const preAuthErr = await waitForCondition(
      () => preAuthReplies.find((m) => m.type === MESSAGE_TYPES.ERROR),
      3000,
      'pre-auth error'
    );
    assert.equal(preAuthErr.payload.code, ERROR_CODES.UNAUTHORIZED);
    assert.equal(captureDriver.getCapturedCount(), 0);
    preAuthWs.close();
    preAuthWs = null;

    // 2. Authenticated BLE GATT client CANNOT start screen streaming (Wi-Fi required)
    const chars = mockBleno.services[0].characteristics;
    const cmdChar = chars.find((c) => c.uuid === BLE_COMMAND_CHAR_UUID);
    const respChar = chars.find((c) => c.uuid === BLE_RESPONSE_CHAR_UUID);
    const bleNotifications = [];
    const bleReassembler = new BleFrameReassembler();
    respChar.onSubscribe('ble-h1', BLE_DEFAULT_CHUNK_BYTES, (buf) => {
      const res = bleReassembler.pushChunk(new Uint8Array(buf));
      if (res.status === 'complete') bleNotifications.push(res.payload);
    });

    const bleKeys = generateIdentityKeyPair();
    const bleNonce = encodeBase64(randomBytes(24));
    const { activePairing: blePair } = await server.pairingManager.startPairing();
    let msgId = 1;
    const writeBle = (env) => {
      const { frames } = fragmentBlePayload(env, { msgId: msgId++, maxChunkBytes: BLE_DEFAULT_CHUNK_BYTES });
      for (const f of frames) {
        cmdChar.onWriteRequest('ble-h1', Buffer.from(f), 0, false, () => {});
      }
    };
    writeBle(
      createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
        deviceId: 'ble-screen-blocked',
        deviceName: 'BLE Viewer Blocked',
        clientPublicKey: bleKeys.publicKey,
        clientNonce: bleNonce,
        pairingCode: blePair.pairingCode,
      })
    );
    const blePending = await waitForCondition(
      () => server.getStateSnapshot().pairing.pendingRequests.find((p) => p.deviceId === 'ble-screen-blocked'),
      3000,
      'BLE pending'
    );
    server.pairingManager.approvePendingRequest(blePending.requestId);
    const bleApprove = await waitForCondition(
      () => bleNotifications.find((m) => m.type === MESSAGE_TYPES.PAIR_APPROVE),
      3000,
      'BLE approve'
    );
    const bleKey = deriveSessionKey(
      deriveSharedSecret(bleApprove.payload.pcIdentity.pcPublicKey, bleKeys.secretKey),
      bleNonce,
      bleApprove.payload.serverNonce,
      bleApprove.payload.pairingId
    );
    const encBleScreen = encryptSessionMessage(
      bleKey,
      1,
      createProtocolEnvelope(MESSAGE_TYPES.SCREEN_CONTROL, {
        type: SCREEN_COMMAND_TYPES.START,
        payload: {},
      })
    );
    writeBle(createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, encBleScreen));
    const bleErrEnc = await waitForCondition(
      () => bleNotifications.find((m) => m.type === MESSAGE_TYPES.ENCRYPTED_ENVELOPE),
      3000,
      'BLE encrypted SCREEN_WIFI_REQUIRED error'
    );
    const bleErrDec = decryptSessionMessage(bleKey, bleErrEnc.payload, 0);
    assert.equal(bleErrDec.data.payload.code, ERROR_CODES.SCREEN_WIFI_REQUIRED);
    mockBleno.emit('disconnect', 'ble-peer', 'ble-h1');

    // 3. Authenticated Wi-Fi Client 1 starts live screen preview -> receives valid decrypted JPEG frames
    client1 = await openAndPairWifiSocket({
      server,
      port,
      deviceId: 'wifi-viewer-1',
      deviceName: 'Pixel Screen Viewer 1',
    });

    client1.sendEncrypted(MESSAGE_TYPES.SCREEN_CONTROL, {
      type: SCREEN_COMMAND_TYPES.START,
      payload: { resolution: 'medium', fps: 15, quality: 'balanced', displayIndex: 0 },
    });

    await waitForCondition(() => client1.binaryFrames.length >= 2, 5000, '2+ binary SCRN frames');
    assert.equal(server.getStateSnapshot().screen.state, SCREEN_STREAM_STATES.STREAMING);

    let lastSeq = 0;
    for (const raw of client1.binaryFrames) {
      const dec = decodeEncryptedScreenFrame({
        sessionKey: client1.sessionKey,
        rawFrame: raw,
        lastSeenSequence: lastSeq,
      });
      assert.equal(dec.ok, true);
      assert.equal(dec.width, 1280);
      assert.equal(dec.height, 720);
      assert.equal(dec.frameBytes[0], 0xff);
      assert.equal(dec.frameBytes[1], 0xd8);
      lastSeq = dec.sequence;
    }

    // 4. Duplicate concurrent stream from Client 2 MUST be rejected cleanly
    client2 = await openAndPairWifiSocket({
      server,
      port,
      deviceId: 'wifi-viewer-2',
      deviceName: 'Pixel Screen Viewer 2',
    });
    client2.sendEncrypted(MESSAGE_TYPES.SCREEN_CONTROL, {
      type: SCREEN_COMMAND_TYPES.START,
      payload: { resolution: 'low', fps: 10, quality: 'low' },
    });
    const dupErr = await waitForCondition(
      () => client2.decryptAllTextEnvelopes().find((m) => m.type === MESSAGE_TYPES.SCREEN_ERROR),
      3000,
      'duplicate stream rejection'
    );
    assert.equal(dupErr.payload.code, ERROR_CODES.RATE_LIMITED);

    // 5. Resolution change on Windows display + live CONFIGURE to display 1 WebP 1080p applies seamlessly
    captureDriver.setDisplay0Resolution(1600, 900);
    const frameCountBeforeCfg = client1.binaryFrames.length;
    client1.sendEncrypted(MESSAGE_TYPES.SCREEN_CONTROL, {
      type: SCREEN_COMMAND_TYPES.CONFIGURE,
      payload: {
        resolution: 'high',
        fps: 20,
        quality: 'high',
        displayIndex: 1,
        encoding: SCREEN_ENCODINGS.WEBP,
      },
    });
    const newFrame = await waitForCondition(() => {
      for (let i = frameCountBeforeCfg; i < client1.binaryFrames.length; i += 1) {
        const d = decodeEncryptedScreenFrame({
          sessionKey: client1.sessionKey,
          rawFrame: client1.binaryFrames[i],
          lastSeenSequence: lastSeq,
        });
        if (d.ok) {
          lastSeq = d.sequence;
          if (d.displayIndex === 1 && d.encoding === SCREEN_ENCODINGS.WEBP && d.width === 1920) {
            return d;
          }
        }
      }
      return null;
    }, 5000, 'reconfigured display 1 WebP 1920x1080 frame');
    assert.equal(newFrame.height, 1080);

    // 6. Windows Admin Control UI exposes clear sharing banner + Stop Sharing button & CSRF protection
    const adminHtml = await (await fetch(adminInfo.url)).text();
    assert.ok(adminHtml.includes('Screen Preview Privacy Monitor'));
    assert.ok(adminHtml.includes('/api/screen/stop'));
    const csrfToken = adminHtml.match(/const CSRF_TOKEN = "([a-f0-9]+)"/)[1];

    const noCsrf = await fetch(`${adminInfo.url}/api/screen/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noCsrf.status, 403);

    const stopByOwner = await fetch(`${adminInfo.url}/api/screen/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-CSRF': csrfToken },
      body: JSON.stringify({}),
    });
    assert.equal(stopByOwner.status, 200);
    assert.equal(server.getStateSnapshot().screen.active, false);
    assert.ok(captureDriver.getReleaseCalls() >= 1);

    const ownerStopStatus = await waitForCondition(
      () =>
        client1
          .decryptAllTextEnvelopes()
          .find((m) => m.type === MESSAGE_TYPES.SCREEN_CONTROL && m.payload?.payload?.stopReason === 'stopped_by_owner'),
      3000,
      'owner stop status sent to client'
    );
    assert.equal(ownerStopStatus.payload.payload.active, false);

    // 7. Restart stream and verify session revocation terminates capture cleanly
    client1.sendEncrypted(MESSAGE_TYPES.SCREEN_CONTROL, {
      type: SCREEN_COMMAND_TYPES.START,
      payload: { resolution: 'low', fps: 10, quality: 'low' },
    });
    await waitForCondition(
      () => server.getStateSnapshot().screen.state === SCREEN_STREAM_STATES.STREAMING,
      4000,
      'stream restarted'
    );

    server.stopAllConnections('revoked_for_security_test');
    await waitForCondition(
      () => server.getStateSnapshot().screen.active === false,
      3000,
      'stream stopped on session revocation'
    );
    assert.equal(server.getStateSnapshot().screen.state, SCREEN_STREAM_STATES.IDLE);

    // 8. Start again and verify server.stop() cleanly shuts down active capture
    const client3 = await openAndPairWifiSocket({
      server,
      port,
      deviceId: 'wifi-viewer-3',
      deviceName: 'Pixel Viewer 3',
    });
    client3.sendEncrypted(MESSAGE_TYPES.SCREEN_CONTROL, {
      type: SCREEN_COMMAND_TYPES.START,
      payload: { resolution: 'medium', fps: 15, quality: 'balanced' },
    });
    await waitForCondition(
      () => server.getStateSnapshot().screen.state === SCREEN_STREAM_STATES.STREAMING,
      4000,
      'client3 stream active'
    );
    const releasesBeforeStop = captureDriver.getReleaseCalls();
    await server.stop();
    assert.equal(server.getStateSnapshot().screen.active, false);
    assert.ok(captureDriver.getReleaseCalls() > releasesBeforeStop);
    client3.ws.close();
  } finally {
    try {
      preAuthWs?.close();
      client1?.ws?.close();
      client2?.ws?.close();
    } catch {
      // Ignore cleanup errors
    }
    await adminServer.stop();
    await bleServer.stop();
    await server.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('ScreenStreamManager drops outdated frames under WebSocket backpressure and adapts Auto preset cleanly', async () => {
  const { ScreenStreamManager } = await import('../src/screen/ScreenStreamManager.js');
  const captureDriver = createTestCaptureDriver();
  const captureService = new ScreenCaptureService({
    platform: 'win32',
    captureDriver,
  });
  const encoder = new ScreenEncoder();
  const streamManager = new ScreenStreamManager({
    captureService,
    encoder,
    maxBufferedBytes: 1024,
  });

  const sentPackets = [];
  const fakeWs = {
    readyState: 1,
    bufferedAmount: 0,
    send: (pkt) => sentPackets.push(pkt),
  };

  const session = {
    sessionId: 'sess-bp-1',
    sessionKey: randomBytes(32),
    revoked: false,
    connectionRef: fakeWs,
  };

  const metricsEvents = [];
  const startRes = await streamManager.start({
    session,
    settings: { resolution: 'auto', fps: 20, quality: 'balanced', displayIndex: 0 },
    onMetricsUpdate: (eff) => metricsEvents.push(eff),
  });
  assert.equal(startRes.ok, true);
  assert.equal(sentPackets.length, 1);

  // Simulate saturated socket write buffer -> ticks must drop instead of queuing frames
  fakeWs.bufferedAmount = 512 * 1024;
  await waitForCondition(
    () => streamManager.getStats().framesDropped >= 3 && metricsEvents.some((e) => e.effectiveResolution === 'low'),
    3000,
    'backpressure drop + auto downgrade to low'
  );
  assert.equal(sentPackets.length, 1);
  assert.ok(streamManager.getStats().framesDropped >= 3);

  await streamManager.stop();
  assert.equal(streamManager.running, false);
});

