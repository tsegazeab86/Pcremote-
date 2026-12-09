export const POINTER_SENSITIVITY_MULTIPLIERS = Object.freeze({
  low: 0.65,
  medium: 1.15,
  high: 1.85,
});

export const SCROLL_SENSITIVITY_MULTIPLIERS = Object.freeze({
  low: 0.55,
  medium: 1.0,
  high: 1.65,
});

const MAX_POINTER_DELTA = 120;
const MAX_SCROLL_DELTA = 80;
const NOISE_FLOOR = 0.25;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure relative pointer movement & scroll calculation engine.
 * Never depends on fake Windows screen dimensions.
 */
export class PointerMovementEngine {
  constructor() {
    this._remX = 0;
    this._remY = 0;
    this._scrollRemX = 0;
    this._scrollRemY = 0;
  }

  reset() {
    this._remX = 0;
    this._remY = 0;
    this._scrollRemX = 0;
    this._scrollRemY = 0;
  }

  resolvePointerMultiplier(level = 'medium', customValue = 1.2) {
    if (level === 'custom') {
      return clamp(Number(customValue) || 1.2, 0.4, 2.5);
    }
    return POINTER_SENSITIVITY_MULTIPLIERS[level] ?? POINTER_SENSITIVITY_MULTIPLIERS.medium;
  }

  resolveScrollMultiplier(level = 'medium') {
    return SCROLL_SENSITIVITY_MULTIPLIERS[level] ?? SCROLL_SENSITIVITY_MULTIPLIERS.medium;
  }

  /**
   * Convert raw touch delta into bounded integer relative pointer deltas.
   */
  processMove(rawDeltaX, rawDeltaY, options = {}) {
    if (!Number.isFinite(rawDeltaX) || !Number.isFinite(rawDeltaY)) {
      return null;
    }

    if (Math.abs(rawDeltaX) < NOISE_FLOOR && Math.abs(rawDeltaY) < NOISE_FLOOR) {
      return null;
    }

    const baseMult = this.resolvePointerMultiplier(
      options.pointerSensitivity,
      options.customSensitivity
    );

    const speed = Math.hypot(rawDeltaX, rawDeltaY);
    const accelFactor = options.pointerAcceleration
      ? 1 + Math.min(0.65, speed * 0.015)
      : 1;

    const scaledX = rawDeltaX * baseMult * accelFactor + this._remX;
    const scaledY = rawDeltaY * baseMult * accelFactor + this._remY;

    const intX = Math.trunc(clamp(scaledX, -MAX_POINTER_DELTA, MAX_POINTER_DELTA));
    const intY = Math.trunc(clamp(scaledY, -MAX_POINTER_DELTA, MAX_POINTER_DELTA));

    this._remX = scaledX - intX;
    this._remY = scaledY - intY;

    if (intX === 0 && intY === 0) {
      return null;
    }

    return { deltaX: intX, deltaY: intY };
  }

  /**
   * Convert two-finger raw pan delta into bounded scroll increments.
   */
  processScroll(rawDeltaX, rawDeltaY, options = {}) {
    if (!Number.isFinite(rawDeltaX) || !Number.isFinite(rawDeltaY)) {
      return null;
    }

    const mult = this.resolveScrollMultiplier(options.scrollSensitivity);
    const scaledX = rawDeltaX * mult * 0.45 + this._scrollRemX;
    const scaledY = rawDeltaY * mult * 0.45 + this._scrollRemY;

    const intX = Math.trunc(clamp(scaledX, -MAX_SCROLL_DELTA, MAX_SCROLL_DELTA));
    const intY = Math.trunc(clamp(scaledY, -MAX_SCROLL_DELTA, MAX_SCROLL_DELTA));

    this._scrollRemX = scaledX - intX;
    this._scrollRemY = scaledY - intY;

    if (intX === 0 && intY === 0) {
      return null;
    }

    return { deltaX: intX, deltaY: intY };
  }
}
