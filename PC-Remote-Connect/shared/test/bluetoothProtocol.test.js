import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLE_DEFAULT_CHUNK_BYTES,
  BLE_MAX_CHUNK_BYTES,
  BLE_MAX_MESSAGE_BYTES,
  BLE_SERVICE_UUID,
  BleFrameReassembler,
  ERROR_CODES,
  MESSAGE_TYPES,
  buildBleStatusPayload,
  createProtocolEnvelope,
  fragmentBlePayload,
  rssiToConnectionQuality,
  validateBleAdapterStatus,
  validateBlePublicStatus,
} from '../index.js';

test('BLE fragmentation and reassembly succeed at 20-byte minimal ATT chunks and 180-byte high MTU', () => {
  const envelope = createProtocolEnvelope(MESSAGE_TYPES.KEY_TEXT, {
    type: 'keyboard.text',
    payload: {
      text: 'Hello Bluetooth LE GATT World! Testing multi-chunk encrypted frame reassembly cleanly.',
    },
  });

  // Minimal 20-byte chunks
  const smallChunks = fragmentBlePayload(envelope, {
    msgId: 12,
    maxChunkBytes: BLE_DEFAULT_CHUNK_BYTES,
  });
  assert.ok(smallChunks.frames.length > 6);
  for (const frame of smallChunks.frames) {
    assert.ok(frame.length <= BLE_DEFAULT_CHUNK_BYTES);
  }

  const reassembler20 = new BleFrameReassembler();
  let lastResult = null;
  for (const b64 of smallChunks.base64Frames) {
    lastResult = reassembler20.pushChunk(b64);
  }
  assert.equal(lastResult.status, 'complete');
  assert.equal(lastResult.payload.type, MESSAGE_TYPES.KEY_TEXT);
  assert.equal(lastResult.payload.payload.payload.text, envelope.payload.payload.text);

  // Larger 180-byte MTU chunks
  const largeChunks = fragmentBlePayload(envelope, {
    msgId: 13,
    maxChunkBytes: BLE_MAX_CHUNK_BYTES,
  });
  assert.ok(largeChunks.frames.length < smallChunks.frames.length);

  const reassembler180 = new BleFrameReassembler();
  let res180 = null;
  for (const frame of largeChunks.frames) {
    res180 = reassembler180.pushChunk(frame);
  }
  assert.equal(res180.status, 'complete');
  assert.equal(res180.payload.id, envelope.id);
});

test('BLE fragmentation rejects payloads exceeding BLE_MAX_MESSAGE_BYTES and malformed chunks', () => {
  const hugePayload = { big: 'x'.repeat(BLE_MAX_MESSAGE_BYTES + 256) };
  assert.throws(
    () => fragmentBlePayload(hugePayload, { msgId: 1 }),
    (err) => err.code === ERROR_CODES.MESSAGE_TOO_LARGE
  );

  const reassembler = new BleFrameReassembler();
  // Too short header
  const shortRes = reassembler.pushChunk(new Uint8Array([1, 2]));
  assert.equal(shortRes.status, 'error');

  // Corrupt JSON chunk with single complete flag
  const badMagic = new Uint8Array([0x00, 0x01, 0, 1, 0, 1, 0x7b]);
  const badMagicRes = reassembler.pushChunk(badMagic);
  assert.equal(badMagicRes.status, 'error');

  // Out-of-order missing chunk index rejection
  const env = createProtocolEnvelope(MESSAGE_TYPES.PING, { ts: 12345 });
  const frag = fragmentBlePayload(env, { msgId: 44, maxChunkBytes: BLE_DEFAULT_CHUNK_BYTES });
  assert.ok(frag.frames.length >= 2);
  const resFirst = reassembler.pushChunk(frag.frames[0]);
  assert.equal(resFirst.status, 'pending');
  // Duplicate chunk index rejected safely
  const dupRes = reassembler.pushChunk(frag.frames[0]);
  assert.equal(dupRes.status, 'error');
});

test('BLE public status schema strips sensitive details and validates RSSI signal bars', () => {
  const payload = buildBleStatusPayload({
    pcDeviceId: 'pc-test-id-1234',
    pcName: 'DEV-PC',
    availability: 'ready',
    pairingActive: true,
  });
  const check = validateBlePublicStatus(payload);
  assert.equal(check.success, true);
  assert.equal(check.data.service, 'pc-remote-connect-ble');
  assert.equal(BLE_SERVICE_UUID, '9c4e0001-7b2e-4f8a-9b10-5c3a8d1e7000');
  assert.equal('pcPublicKey' in check.data, false);
  assert.equal('secretKey' in check.data, false);

  const adapterCheck = validateBleAdapterStatus({
    supported: true,
    runtimeSupported: true,
    available: true,
    adapterState: 'poweredOn',
    permissionState: 'granted',
  });
  assert.equal(adapterCheck.success, true);

  assert.equal(rssiToConnectionQuality(-50), 4);
  assert.equal(rssiToConnectionQuality(-66), 3);
  assert.equal(rssiToConnectionQuality(-78), 2);
  assert.equal(rssiToConnectionQuality(-90), 1);
  assert.equal(rssiToConnectionQuality(-95), 0);
  assert.equal(rssiToConnectionQuality(null), null);
});
