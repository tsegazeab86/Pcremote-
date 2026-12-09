/**
 * Sliding-window rate limiter to protect pairing codes, authentication handshakes, and command bursts.
 */
export class RateLimiter {
  constructor() {
    /** @type {Map<string, number[]>} */
    this.buckets = new Map();
  }

  consume(key, maxRequests, windowMs, now = Date.now()) {
    const timestamps = this.buckets.get(key) || [];
    const cutoff = now - windowMs;
    const recent = timestamps.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      this.buckets.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: recent[0] + windowMs - now,
      };
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - recent.length),
      retryAfterMs: 0,
    };
  }

  reset(keyPrefix) {
    if (!keyPrefix) {
      this.buckets.clear();
      return;
    }
    for (const key of this.buckets.keys()) {
      if (key.startsWith(keyPrefix)) {
        this.buckets.delete(key);
      }
    }
  }
}
