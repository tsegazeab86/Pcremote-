import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  CONNECTION_STATUS,
  ERROR_CODES,
  SCREEN_ENCODINGS,
  SCREEN_STREAM_STATES,
  TRANSPORT_TYPES,
  computeScaledDimensions,
  encodeEncryptedScreenFrame,
  randomBytes,
} from '@pc-remote-connect/shared';
import { createPCWebSocketServer } from '../../pc-agent/src/server/WebSocketServer.js';
import { createWindowsInputDriver } from '../../pc-agent/src/controllers/WindowsInputDriver.js';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import { createMobileIdentityManager } from '../services/security/mobileCryptoCore.js';
import { createScreenFrameDecoder } from '../features/screen/services/ScreenFrameDecoder.js';
import { createScreenStreamService } from '../features/screen/services/ScreenStreamService.js';
import { createScreenStore } from '../features/screen/store/screenStore.js';

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-mobile-screen-'));
}

function makeTestRgba(width, height, r = 30, g = 90, b = 200) {
  const buf = Buffer.allocUnsafe(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }
  return buf;
}

function createTestDriver() {
  return {
    isSupported: () => true,
    listDisplays: () => [
      {
        index: 0,
        id: 'DISPLAY1',
        name: 'Primary Monitor',
        width: 1920,
        height: 1080,
        x: 0,
        y: 0,
        isPrimary: true,
      },
      {
        index: 1,
        id: 'DISPLAY2',
        name: 'Secondary Monitor',
        width: 2560,
        height: 1440,
        x: 1920,
        y: 0,
        isPrimary: false,
      },
    ],
    captureFrame: async ({ displayIndex = 0, maxWidth = 1280, maxHeight = 720 }) => {
      const srcW = displayIndex === 1 ? 2560 : 1920;
      const srcH = displayIndex === 1 ? 1440 : 1080;
      const { width, height } = computeScaledDimensions(srcW, srcH, maxWidth, maxHeight);
      return {
        ok: true,
        displayIndex,
        sourceWidth: srcW,
        sourceHeight: srcH,
        width,
        height,
        channels: 4,
        rawRgba: makeTestRgba(width, height, displayIndex === 1 ? 20 : 60, 140, 230),
        capturedAtMs: Date.now(),
      };
    },
    releaseResources: () => {},
  };
}

function waitForCondition(predicate, timeoutMs = 5000, description = 'condition') {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      try {
        const res = predicate();
        if (res) return resolve(res);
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

test('ScreenFrameDecoder converts AEAD frames to in-memory data URIs and rejects tampered or out-of-order frames', () => {
  const decoder = createScreenFrameDecoder();
  const key = randomBytes(32);
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);

  const packet1 = encodeEncryptedScreenFrame({
    sessionKey: key,
    sequence: 1,
    width: 1280,
    height: 720,
    encoding: SCREEN_ENCODINGS.JPEG,
    timestampMs: Date.now() - 12,
    frameBytes: jpegBytes,
  });

  const dec1 = decoder.decode({ rawFrame: packet1, sessionKey: key });
  assert.equal(dec1.ok, true);
  assert.ok(dec1.frame.uri.startsWith('data:image/jpeg;base64,'));
  assert.equal(dec1.frame.width, 1280);
  assert.equal(dec1.frame.height, 720);
  assert.ok(typeof dec1.frame.latencyMs === 'number' && dec1.frame.latencyMs >= 0);

  // Stale replay rejected cleanly
  const replay = decoder.decode({ rawFrame: packet1, sessionKey: key });
  assert.equal(replay.ok, false);
  assert.equal(replay.stale, true);

  // Tampered packet rejected
  const tampered = new Uint8Array(packet1);
  tampered[tampered.length - 1] ^= 0xff;
  const bad = decoder.decode({ rawFrame: tampered, sessionKey: key });
  assert.equal(bad.ok, false);
});

test('End-to-end mobile screenStore + ScreenStreamService pairs over Wi-Fi, renders live JPEG frames, switches quality/FPS, respects Bluetooth block & PC stop, and never auto-restarts', async () => {
  const dataDir = createTempDir();
  const captureDriver = createTestDriver();

  const pcServer = createPCWebSocketServer({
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

  const identityManager = createMobileIdentityManager({ deviceName: 'Mobile Screen Test' });
  const manager = createConnectionManager({
    wifiOptions: {
      identityManager,
      getNetworkContext: async () => ({ ipAddress: '127.0.0.1', isConnected: true, type: 'WIFI' }),
    },
  });

  const streamService = createScreenStreamService(manager);
  const screenStore = createScreenStore(streamService);

  try {
    const { port } = await pcServer.start();

    // 1. Initial store state is IDLE with zero fake frames
    assert.equal(screenStore.getState().streamState, SCREEN_STREAM_STATES.IDLE);
    assert.equal(screenStore.getState().currentFrame, null);

    // 2. While disconnected, startPreview fails cleanly
    const discStart = await screenStore.getState().startPreview();
    assert.equal(discStart.ok, false);
    screenStore.getState().clearError();

    // 3. Simulated Bluetooth-only connectionManager rejects screen streaming cleanly with SCREEN_WIFI_REQUIRED
    const mockBleManager = {
      sendScreenControl: async () => ({
        ok: false,
        code: ERROR_CODES.SCREEN_WIFI_REQUIRED,
        messageKey: 'screen.errors.wifiRequired',
      }),
      subscribe: () => () => {},
    };
    const bleStore = createScreenStore(createScreenStreamService(mockBleManager));
    const bleAttempt = await bleStore.getState().startPreview();
    assert.equal(bleAttempt.ok, false);
    assert.equal(bleAttempt.code, ERROR_CODES.SCREEN_WIFI_REQUIRED);

    // 4. Pair over Wi-Fi WebSocket
    const { activePairing } = await pcServer.pairingManager.startPairing();
    const pairPromise = manager.pair({
      host: '127.0.0.1',
      port,
      tls: false,
      pairingId: activePairing.pairingId,
      pairingCode: activePairing.pairingCode,
      pcDeviceId: activePairing.qrPayload.pcDeviceId,
      pcPublicKey: activePairing.qrPayload.pcPublicKey,
      timeoutMs: 8000,
    });

    const pending = await waitForCondition(
      () => pcServer.getStateSnapshot().pairing.pendingRequests[0],
      3000,
      'pending pair request'
    );
    pcServer.pairingManager.approvePendingRequest(pending.requestId);
    const pairResult = await pairPromise;
    assert.equal(pairResult.ok, true);
    assert.equal(pairResult.connectionStatus, CONNECTION_STATUS.CONNECTED);
    assert.equal(pairResult.activeTransport, TRANSPORT_TYPES.WIFI);

    // 5. Explicit user action starts screen preview -> real JPEG frames populate store + double buffer
    const startRes = await screenStore.getState().startPreview();
    assert.equal(startRes.ok, true);

    await waitForCondition(
      () => screenStore.getState().metrics.framesReceived >= 2 && screenStore.getState().previousFrameUri,
      5000,
      '2+ real frames decoded in screenStore'
    );

    const liveState = screenStore.getState();
    assert.equal(liveState.streamState, SCREEN_STREAM_STATES.STREAMING);
    assert.equal(liveState.active, true);
    assert.ok(liveState.currentFrame.uri.startsWith('data:image/jpeg;base64,'));
    assert.equal(liveState.metrics.actualWidth, 1280);
    assert.equal(liveState.metrics.actualHeight, 720);
    assert.ok(liveState.metrics.measuredFps >= 1);
    assert.equal(liveState.displays.length, 2);

    // 6. Live quality/FPS/display change updates incoming frame geometry without duplicate streams
    const updRes = await screenStore.getState().updateSettings({
      resolution: 'high',
      fps: 20,
      quality: 'high',
      displayIndex: 1,
    });
    assert.equal(updRes.ok, true);
    await waitForCondition(
      () => screenStore.getState().metrics.actualWidth === 1920 && screenStore.getState().metrics.actualHeight === 1080,
      5000,
      'updated 1920x1080 display 1 frames'
    );

    // 7. Stop Preview clears frames cleanly on both Android and Windows
    await screenStore.getState().stopPreview('user_stopped');
    assert.equal(screenStore.getState().streamState, SCREEN_STREAM_STATES.IDLE);
    assert.equal(screenStore.getState().currentFrame, null);
    await waitForCondition(
      () => pcServer.getStateSnapshot().screen.active === false,
      3000,
      'PC Agent screen stream stopped after mobile stopPreview'
    );

    // 8. Re-start then trigger Windows owner Stop Sharing -> Android clears frames and records stopped_by_owner
    await screenStore.getState().startPreview({ resolution: 'low', fps: 10, quality: 'low', displayIndex: 0 });
    await waitForCondition(
      () => screenStore.getState().streamState === SCREEN_STREAM_STATES.STREAMING,
      5000,
      'restarted low preset stream'
    );

    await pcServer.stopScreenSharingByOwner('stopped_by_owner');
    await waitForCondition(
      () => screenStore.getState().streamState === SCREEN_STREAM_STATES.IDLE && screenStore.getState().stopReason === 'stopped_by_owner',
      4000,
      'mobile stopped cleanly after PC owner stop'
    );
    assert.equal(screenStore.getState().currentFrame, null);

    // 9. Disconnect and reconnect -> must NOT silently restart screen sharing
    await manager.disconnect();
    const recon = await manager.connect({
      transport: TRANSPORT_TYPES.WIFI,
      host: '127.0.0.1',
      port,
    });
    assert.equal(recon.ok, true);
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(screenStore.getState().streamState, SCREEN_STREAM_STATES.IDLE);
    assert.equal(screenStore.getState().active, false);
    assert.equal(pcServer.getStateSnapshot().screen.active, false);
  } finally {
    await manager.disconnect();
    await pcServer.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
