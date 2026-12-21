const IMAGE_SIGNATURES = Object.freeze({
  'image/jpeg': bytes => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': bytes => bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value),
  'image/webp': bytes => bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0,4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP',
});

export function detectImageMime(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  for (const [mime, matches] of Object.entries(IMAGE_SIGNATURES)) {
    if (matches(bytes)) return mime;
  }
  return null;
}

export function isDeclaredImageMimeValid(declaredMime, bytes) {
  const declared = String(declaredMime || '').toLowerCase().split(';')[0].trim();
  return Boolean(IMAGE_SIGNATURES[declared]) && detectImageMime(bytes) === declared;
}

/**
 * Best-effort per-process rate limiter.
 * It is not a distributed limit and must not be described as authentication
 * or as the final production abuse-control layer.
 */
export function createMemoryRateLimiter({
  limit = 10,
  windowMs = 60_000,
  maxKeys = 2_000,
} = {}) {
  if (!Number.isInteger(limit) || limit < 1) throw new TypeError('limit must be a positive integer');
  if (!Number.isFinite(windowMs) || windowMs < 1) throw new TypeError('windowMs must be positive');
  if (!Number.isInteger(maxKeys) || maxKeys < 1) throw new TypeError('maxKeys must be a positive integer');

  const buckets = new Map();

  function prune(now) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
    if (buckets.size <= maxKeys) return;
    const oldest = [...buckets.entries()].sort((a,b) => a[1].resetAt - b[1].resetAt);
    for (let index = 0; index < oldest.length - maxKeys; index += 1) {
      buckets.delete(oldest[index][0]);
    }
  }

  return {
    consume(key, now = Date.now()) {
      const identity = String(key || 'unknown').slice(0, 160);
      prune(now);
      let bucket = buckets.get(identity);
      if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + windowMs };
        buckets.set(identity, bucket);
        prune(now);
      }
      if (bucket.count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
        };
      }
      bucket.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, limit - bucket.count),
        retryAfterSeconds: 0,
      };
    },
    size() {
      return buckets.size;
    },
  };
}

export function getRequestClientKey(request) {
  const realIp = request?.headers?.get?.('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = request?.headers?.get?.('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  return first || 'unknown';
}
