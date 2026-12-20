// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createShortTtlCache } from "./ttl-cache";

describe("createShortTtlCache", () => {
  it("coalesces concurrent calls and serves fresh values within TTL, then refreshes after expiry", async () => {
    let now = 1_000;
    const cache = createShortTtlCache<string>(5_000, { now: () => now, forceEnable: true });
    let resolveFirst!: (v: string) => void;
    const loader = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
      .mockResolvedValueOnce("second");

    const p1 = cache.get("k", loader);
    const p2 = cache.get("k", loader);
    expect(loader).toHaveBeenCalledTimes(1);
    resolveFirst("first");
    expect(await Promise.all([p1, p2])).toEqual(["first", "first"]);

    // Within TTL: returns cached value without invoking loader
    now = 5_999;
    expect(await cache.get("k", loader)).toBe("first");
    expect(loader).toHaveBeenCalledTimes(1);

    // Strictly expired at TTL boundary: invokes loader again
    now = 6_000;
    expect(await cache.get("k", loader)).toBe("second");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("fails closed on error without retaining rejected promises or falling back to expired data", async () => {
    let now = 1_000;
    const cache = createShortTtlCache<string>(1_000, { now: () => now, forceEnable: true });
    const loader = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("fresh")
      .mockRejectedValueOnce(new Error("shopify down"))
      .mockResolvedValueOnce("recovered");

    expect(await cache.get("k", loader)).toBe("fresh");
    now = 2_500; // expired
    await expect(cache.get("k", loader)).rejects.toThrow("shopify down");
    // Immediately retryable after failure (rejected promise was not cached)
    expect(await cache.get("k", loader)).toBe("recovered");
    expect(loader).toHaveBeenCalledTimes(3);
  });
});
