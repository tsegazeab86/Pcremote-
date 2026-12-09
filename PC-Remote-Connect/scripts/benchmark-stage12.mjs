import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { WebSocket } from '../pc-agent/node_modules/ws/wrapper.mjs';
import {
  FILE_CHUNK_BYTES,
  FILE_COMMAND_TYPES,
  MESSAGE_TYPES,
  MOUSE_COMMAND_TYPES,
  PROTOCOL_VERSION,
  SCREEN_ENCODINGS,
  createProtocolEnvelope,
  decryptSessionMessage,
  deriveSessionKey,
  deriveSharedSecret,
  encodeBase64,
  encryptSessionMessage,
  generateIdentityKeyPair,
  randomBytes,
} from '../shared/index.js';
import { createPCWebSocketServer } from '../pc-agent/src/server/WebSocketServer.js';
import { createWindowsInputDriver } from '../pc-agent/src/controllers/WindowsInputDriver.js';
import { ScreenEncoder } from '../pc-agent/src/screen/ScreenEncoder.js';

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

function waitForCondition(predicate, timeoutMs = 8000, label = 'condition') {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const val = predicate();
      if (val) return resolve(val);
      if (performance.now() - started >= timeoutMs) {
        return reject(new Error(`Timeout waiting for ${label}`));
      }
      setTimeout(tick, 5);
    };
    tick();
  });
}

async function runBenchmarks() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-bench-data-'));
  const transferDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcr-bench-xfer-'));

  const server = createPCWebSocketServer({
    bindHost: '127.0.0.1',
    displayHost: '127.0.0.1',
    port: 0,
    adminPort: 0,
    dataDir,
    transferDir,
    enableUdpDiscovery: false,
    telemetryIntervalMs: 60000,
    inputDriver: createWindowsInputDriver({ sendInputs: (inputs) => inputs.length }),
  });

  let ws = null;
  try {
    const startBegin = performance.now();
    const started = await server.start();
    const agentStartMs = performance.now() - startBegin;

    // 1. Pairing & X25519 + XSalsa20-Poly1305 session derivation over loopback WebSocket
    const pairBegin = performance.now();
    const { activePairing } = await server.pairingManager.startPairing();
    const clientKeys = generateIdentityKeyPair();
    const clientNonce = encodeBase64(randomBytes(24));

    ws = new WebSocket(`ws://127.0.0.1:${started.port}`);
    await new Promise((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });

    const plainQueue = [];
    const decWaiters = new Map();
    let sessionKey = null;
    let inboundSeq = 0;

    ws.on('message', (raw) => {
      const env = JSON.parse(Buffer.from(raw).toString('utf8'));
      if (env.type === MESSAGE_TYPES.ENCRYPTED_ENVELOPE && sessionKey) {
        const dec = decryptSessionMessage(sessionKey, env.payload, inboundSeq);
        if (dec.ok) {
          inboundSeq = dec.seq;
          const reqId = dec.data?.payload?.requestId;
          if (reqId && decWaiters.has(reqId)) {
            const resolve = decWaiters.get(reqId);
            decWaiters.delete(reqId);
            resolve(dec.data);
          }
        }
      } else {
        plainQueue.push(env);
      }
    });

    ws.send(
      JSON.stringify(
        createProtocolEnvelope(MESSAGE_TYPES.PAIR_REQUEST, {
          deviceId: 'bench-android-1',
          deviceName: 'Benchmark Harness',
          clientPublicKey: clientKeys.publicKey,
          clientNonce,
          pairingId: activePairing.pairingId,
          pairingCode: activePairing.pairingCode,
        })
      )
    );

    const pending = await waitForCondition(
      () => server.getStateSnapshot().pairing.pendingRequests[0],
      5000,
      'pending request'
    );
    server.pairingManager.approvePendingRequest(pending.requestId);
    const approveMsg = await waitForCondition(
      () => plainQueue.find((m) => m.type === MESSAGE_TYPES.PAIR_APPROVE),
      5000,
      'PAIR_APPROVE'
    );

    const sharedSecret = deriveSharedSecret(approveMsg.payload.pcIdentity.pcPublicKey, clientKeys.secretKey);
    sessionKey = deriveSessionKey(
      sharedSecret,
      clientNonce,
      approveMsg.payload.serverNonce,
      approveMsg.payload.pairingId
    );
    const pairingHandshakeMs = performance.now() - pairBegin;

    let outboundSeq = 1;
    function sendEncrypted(msgType, payload) {
      const inner = createProtocolEnvelope(msgType, payload);
      const enc = encryptSessionMessage(sessionKey, outboundSeq++, inner);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          decWaiters.delete(inner.id);
          reject(new Error(`Command timeout for ${msgType}`));
        }, 5000);
        decWaiters.set(inner.id, (resp) => {
          clearTimeout(timer);
          resolve(resp);
        });
        ws.send(JSON.stringify(createProtocolEnvelope(MESSAGE_TYPES.ENCRYPTED_ENVELOPE, enc)));
      });
    }

    // 2. 100 sequential encrypted MOUSE_MOVE loopback RTT measurements (within default 150/sec production limit)
    const rtts = [];
    const mouseBatchStart = performance.now();
    for (let i = 0; i < 100; i += 1) {
      const t0 = performance.now();
      const res = await sendEncrypted(MESSAGE_TYPES.MOUSE_MOVE, {
        type: MOUSE_COMMAND_TYPES.MOVE,
        payload: { deltaX: 4, deltaY: -2 },
      });
      if (!res?.payload?.ok) {
        throw new Error(`Encrypted mouse command failed: ${JSON.stringify(res)}`);
      }
      rtts.push(performance.now() - t0);
    }
    const mouseTotalMs = performance.now() - mouseBatchStart;
    const sortedRtts = [...rtts].sort((a, b) => a - b);
    const meanRttMs = rtts.reduce((acc, v) => acc + v, 0) / rtts.length;

    // 3. 1 MiB chunked encrypted Wi-Fi file upload & download
    const payloadBytes = 1024 * 1024;
    const sampleBuf = Buffer.alloc(payloadBytes, 0x5a);
    const uploadStart = performance.now();
    const initUp = await sendEncrypted(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.UPLOAD_INIT,
      payload: { fileName: 'bench-1mb.bin', size: payloadBytes },
    });
    const { transferId, chunkBytes = FILE_CHUNK_BYTES } = initUp.payload.transferData;
    let offset = 0;
    let chunkIndex = 0;
    while (offset < sampleBuf.byteLength) {
      const slice = sampleBuf.subarray(offset, offset + chunkBytes);
      await sendEncrypted(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
        version: PROTOCOL_VERSION,
        type: FILE_COMMAND_TYPES.UPLOAD_CHUNK,
        payload: { transferId, index: chunkIndex++, dataBase64: slice.toString('base64') },
      });
      offset += slice.byteLength;
    }
    await sendEncrypted(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.UPLOAD_COMPLETE,
      payload: { transferId },
    });
    const uploadMs = performance.now() - uploadStart;

    const downloadStart = performance.now();
    const initDown = await sendEncrypted(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.DOWNLOAD_INIT,
      payload: { fileName: 'bench-1mb.bin' },
    });
    const downId = initDown.payload.transferData.transferId;
    const totalChunks = initDown.payload.transferData.totalChunks;
    for (let i = 0; i < totalChunks; i += 1) {
      await sendEncrypted(MESSAGE_TYPES.FILE_TRANSFER_COMMAND, {
        version: PROTOCOL_VERSION,
        type: FILE_COMMAND_TYPES.DOWNLOAD_CHUNK,
        payload: { transferId: downId, index: i },
      });
    }
    const downloadMs = performance.now() - downloadStart;

    // 4. Real sharp 1280x720 RGBA frame encode benchmark (10 JPEG + 10 WebP frames)
    const width = 1280;
    const height = 720;
    const rawRgba = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 4;
        rawRgba[idx] = x & 0xff;
        rawRgba[idx + 1] = y & 0xff;
        rawRgba[idx + 2] = (x ^ y) & 0xff;
        rawRgba[idx + 3] = 255;
      }
    }

    const encoder = new ScreenEncoder();
    const jpegTimes = [];
    let jpegBytes = 0;
    for (let i = 0; i < 10; i += 1) {
      const t0 = performance.now();
      const out = await encoder.encodeFrame({
        rawRgba,
        width,
        height,
        encoding: SCREEN_ENCODINGS.JPEG,
        quality: 68,
      });
      jpegTimes.push(performance.now() - t0);
      jpegBytes = out.byteLength;
    }

    const webpTimes = [];
    let webpBytes = 0;
    for (let i = 0; i < 10; i += 1) {
      const t0 = performance.now();
      const out = await encoder.encodeFrame({
        rawRgba,
        width,
        height,
        encoding: SCREEN_ENCODINGS.WEBP,
        quality: 68,
      });
      webpTimes.push(performance.now() - t0);
      webpBytes = out.byteLength;
    }

    const mem = process.memoryUsage();
    const stopBegin = performance.now();
    ws.close();
    await server.stop();
    const agentStopMs = performance.now() - stopBegin;

    const results = {
      environment: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        cpuModel: os.cpus()?.[0]?.model || 'unknown',
        cpuCores: os.cpus()?.length || 0,
      },
      agentLifecycle: {
        coldStartMs: Number(agentStartMs.toFixed(2)),
        gracefulStopMs: Number(agentStopMs.toFixed(2)),
        pairingHandshakeMs: Number(pairingHandshakeMs.toFixed(2)),
      },
      encryptedLoopbackMouse100: {
        count: 100,
        totalMs: Number(mouseTotalMs.toFixed(2)),
        meanRttMs: Number(meanRttMs.toFixed(3)),
        p50RttMs: Number(percentile(sortedRtts, 0.5).toFixed(3)),
        p95RttMs: Number(percentile(sortedRtts, 0.95).toFixed(3)),
        commandsPerSec: Number(((100 * 1000) / mouseTotalMs).toFixed(1)),
      },
      encryptedFileTransfer1MiB: {
        chunkBytes,
        totalChunks,
        uploadMs: Number(uploadMs.toFixed(2)),
        uploadMiBPerSec: Number((1 / (uploadMs / 1000)).toFixed(2)),
        downloadMs: Number(downloadMs.toFixed(2)),
        downloadMiBPerSec: Number((1 / (downloadMs / 1000)).toFixed(2)),
      },
      screenEncoder720p: {
        resolution: '1280x720',
        jpegMeanMs: Number((jpegTimes.reduce((a, b) => a + b, 0) / jpegTimes.length).toFixed(2)),
        jpegFrameBytes: jpegBytes,
        webpMeanMs: Number((webpTimes.reduce((a, b) => a + b, 0) / webpTimes.length).toFixed(2)),
        webpFrameBytes: webpBytes,
      },
      processMemoryMB: {
        rssMB: Number((mem.rss / (1024 * 1024)).toFixed(1)),
        heapUsedMB: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
      },
    };

    console.log(JSON.stringify(results, null, 2));
  } finally {
    try {
      ws?.close();
    } catch {
      // ignore
    }
    try {
      await server.stop();
    } catch {
      // ignore
    }
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(transferDir, { recursive: true, force: true });
  }
}

runBenchmarks().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
