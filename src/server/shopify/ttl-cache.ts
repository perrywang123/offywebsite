export interface ShortTtlCacheOptions {
  now?: () => number;
  /** Optional refresh on a still-valid read. Never changes the hard deadline. */
  refreshAheadMs?: number;
  /** Override automatic Vitest bypass when unit-testing the cache itself. */
  forceEnable?: boolean;
}

interface Entry<T> {
  value: T;
  expiresAt: number;
}

/**
 * In-flight coalescing cache with strict TTL expiry and fail-closed error semantics.
 * Never serves stale values after expiry and never caches rejected promises.
 * Only intended for non-price structural metadata (e.g. country lists, collection metadata,
 * regional visibility handle sets) — never product prices or checkout availability.
 */
export function createShortTtlCache<T>(ttlMs: number, options: ShortTtlCacheOptions = {}) {
  const now = options.now ?? (() => Date.now());
  const values = new Map<string, Entry<T>>();
  const inflight = new Map<string, Promise<T>>();

  function enabled(): boolean {
    if (options.forceEnable) return true;
    return !process.env.VITEST;
  }

  const refreshAheadMs = Math.max(0, Math.min(ttlMs, options.refreshAheadMs ?? 0));

  async function load(key: string, loader: () => Promise<T>): Promise<T> {
    const pending = inflight.get(key);
    if (pending) return pending;
    const request = loader();
    inflight.set(key, request);
    try {
      const value = await request;
      // Clear invalidates both the previous value and the right of its loader to publish.
      if (inflight.get(key) === request) values.set(key, { value, expiresAt: now() + ttlMs });
      return value;
    } finally {
      if (inflight.get(key) === request) inflight.delete(key);
    }
  }

  return {
    async get(key: string, loader: () => Promise<T>): Promise<T> {
      if (!enabled()) return loader();
      const current = values.get(key);
      if (current) {
        const remaining = current.expiresAt - now();
        if (remaining > 0) {
          if (remaining <= refreshAheadMs && !inflight.has(key)) {
            // Only the speculative call can ignore a failure. Expired callers await the real request.
            void load(key, loader).catch(() => undefined);
          }
          return current.value;
        }
        values.delete(key);
      }
      return load(key, loader);
    },
    clear(): void {
      values.clear();
      inflight.clear();
    },
  };
}
