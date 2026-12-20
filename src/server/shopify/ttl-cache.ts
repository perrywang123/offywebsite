export interface ShortTtlCacheOptions {
  now?: () => number;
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

  return {
    async get(key: string, loader: () => Promise<T>): Promise<T> {
      if (!enabled()) return loader();

      const current = values.get(key);
      if (current) {
        if (now() < current.expiresAt) return current.value;
        values.delete(key);
      }

      const pending = inflight.get(key);
      if (pending) return pending;

      const promise = loader().then(
        (value) => {
          values.set(key, { value, expiresAt: now() + ttlMs });
          inflight.delete(key);
          return value;
        },
        (error: unknown) => {
          inflight.delete(key);
          throw error;
        },
      );
      inflight.set(key, promise);
      return promise;
    },
    clear(): void {
      values.clear();
      inflight.clear();
    },
  };
}
