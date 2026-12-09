export const GESTURE_THRESHOLDS = Object.freeze({
  MAX_TAP_DISTANCE_PX: 10,
  MIN_PAN_DISTANCE_PX: 6,
  DOUBLE_TAP_MAX_DELAY_MS: 280,
  TWO_FINGER_TAP_MAX_DISTANCE_PX: 16,
  MOVE_THROTTLE_MS: 16,
});

/**
 * Pure gesture classification helpers for preventing tap/drag conflicts and duplicate clicks.
 */
export function isTapWithinSlop(dx, dy, maxDistance = GESTURE_THRESHOLDS.MAX_TAP_DISTANCE_PX) {
  return Math.hypot(dx, dy) <= maxDistance;
}

export function shouldThrottleDispatch(lastTimestampMs, nowMs, intervalMs = GESTURE_THRESHOLDS.MOVE_THROTTLE_MS) {
  return nowMs - lastTimestampMs < intervalMs;
}

export function createGestureSession() {
  let activePointerCount = 0;
  let cancelled = false;
  let lastMoveDispatchAt = 0;

  return {
    start(pointerCount = 1) {
      activePointerCount = pointerCount;
      cancelled = false;
    },
    cancel() {
      cancelled = true;
      activePointerCount = 0;
    },
    isCancelled() {
      return cancelled;
    },
    getPointerCount() {
      return activePointerCount;
    },
    canDispatchMove(nowMs = Date.now()) {
      if (cancelled) return false;
      if (shouldThrottleDispatch(lastMoveDispatchAt, nowMs)) return false;
      lastMoveDispatchAt = nowMs;
      return true;
    },
    end() {
      activePointerCount = 0;
      cancelled = false;
    },
  };
}
