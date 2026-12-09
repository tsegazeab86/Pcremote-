import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES, MOUSE_COMMAND_TYPES } from '@pc-remote-connect/shared';
import { PointerMovementEngine } from '../features/touchpad/services/PointerMovement.js';
import {
  isTapWithinSlop,
  shouldThrottleDispatch,
  createGestureSession,
} from '../features/touchpad/services/GestureProcessor.js';
import { createMouseCommandService } from '../features/touchpad/services/MouseCommandService.js';
import { createConnectionManager } from '../services/connection/ConnectionManager.js';
import {
  createTouchpadStore,
  DEFAULT_TOUCHPAD_PREFERENCES,
} from '../features/touchpad/store/touchpadPreferencesCore.js';

test('PointerMovementEngine scales, accelerates, clamps, and carries remainders', () => {
  const engine = new PointerMovementEngine();

  const low = engine.processMove(5, 5, { pointerSensitivity: 'low', pointerAcceleration: false });
  engine.reset();
  const high = engine.processMove(5, 5, { pointerSensitivity: 'high', pointerAcceleration: false });
  assert.ok(high.deltaX > low.deltaX);

  engine.reset();
  const clamped = engine.processMove(5000, -5000, { pointerSensitivity: 'high', pointerAcceleration: true });
  assert.equal(clamped.deltaX, 120);
  assert.equal(clamped.deltaY, -120);

  engine.reset();
  const scroll = engine.processScroll(0, 10, { scrollSensitivity: 'medium' });
  assert.equal(scroll.deltaY, 4);
});

test('GestureProcessor resolves tap slop, throttle, and cancellation', () => {
  assert.equal(isTapWithinSlop(4, 3), true);
  assert.equal(isTapWithinSlop(20, 0), false);
  assert.equal(shouldThrottleDispatch(1000, 1005, 16), true);
  assert.equal(shouldThrottleDispatch(1000, 1020, 16), false);

  const session = createGestureSession();
  session.start(1);
  assert.equal(session.canDispatchMove(1000), true);
  session.cancel();
  assert.equal(session.isCancelled(), true);
  assert.equal(session.canDispatchMove(2000), false);
});

test('MouseCommandService validates payloads and blocks commands while disconnected', async () => {
  const manager = createConnectionManager();
  const service = createMouseCommandService(manager);

  const invalid = await service.sendCommand('mouse.arbitraryShell', {});
  assert.equal(invalid.ok, false);
  assert.equal(invalid.delivered, false);
  assert.equal(invalid.code, ERROR_CODES.INVALID_MESSAGE_FORMAT);

  const blocked = await service.sendLeftClick();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.delivered, false);
  assert.equal(blocked.code, ERROR_CODES.TRANSPORT_UNAVAILABLE);
  assert.equal(blocked.command.type, MOUSE_COMMAND_TYPES.CLICK);
});

test('touchpadStore persists preferences, preserves settings across mode switch, and resets cleanly', async () => {
  const mem = new Map();
  const memoryAdapter = {
    getItem: async (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: async (k, v) => mem.set(k, v),
    removeItem: async (k) => mem.delete(k),
  };

  const store = createTouchpadStore(memoryAdapter);
  store.getState().setPointerSensitivity('custom');
  store.getState().setCustomSensitivity(2.1);
  store.getState().setMode('advanced');
  store.getState().setHapticFeedback(false);
  store.getState().setMode('basic');

  assert.equal(store.getState().mode, 'basic');
  assert.equal(store.getState().pointerSensitivity, 'custom');
  assert.equal(store.getState().customSensitivity, 2.1);
  assert.equal(store.getState().hapticFeedback, false);

  store.getState().resetDefaults();
  assert.equal(store.getState().mode, DEFAULT_TOUCHPAD_PREFERENCES.mode);
  assert.equal(store.getState().pointerSensitivity, DEFAULT_TOUCHPAD_PREFERENCES.pointerSensitivity);
  assert.equal(store.getState().hapticFeedback, DEFAULT_TOUCHPAD_PREFERENCES.hapticFeedback);
});
