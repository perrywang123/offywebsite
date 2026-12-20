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

describe("structural refresh ahead", () => {
  let now = 0;
  function setup() {
    now = 0;
    return createShortTtlCache<string>(180000, {
      now: () => now,
      forceEnable: true,
      refreshAheadMs: 30000,
    });
  }
  it("serves a valid hit immediately and shares the same refresh across expiry", async () => {
    const cache = setup();
    await cache.get("a", async () => "original");
    let finish!: (v: string) => void;
    const refresh = vi.fn(
      () =>
        new Promise<string>((r) => {
          finish = r;
        }),
    );
    now = 149999;
    expect(await cache.get("a", refresh)).toBe("original");
    expect(refresh).not.toHaveBeenCalled();
    now = 150000;
    const read = () => cache.get("a", refresh);
    expect(await Promise.all([read(), read()])).toEqual(["original", "original"]);
    expect(refresh).toHaveBeenCalledTimes(1);
    now = 180000;
    const expired = read();
    finish("fresh");
    expect(await expired).toBe("fresh");
    expect(refresh).toHaveBeenCalledTimes(1);
    now = 300000;
    expect(await read()).toBe("fresh");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("does not extend a failed refresh or return an expired value to a waiter", async () => {
    const cache = setup();
    await cache.get("a", async () => "original");
    let fail!: (e: Error) => void;
    const refresh = vi.fn(
      () =>
        new Promise<string>((_, reject) => {
          fail = reject;
        }),
    );
    now = 150010;
    expect(await cache.get("a", refresh)).toBe("original");
    expect(refresh).toHaveBeenCalledTimes(1);
    now = 180000;
    const expired = cache.get("a", refresh);
    fail(Error("offline"));
    await expect(expired).rejects.toThrow("offline");
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(cache.get("a", async () => "retry")).resolves.toBe("retry");
  });
  it("preserves the hard expiry even if the background loader throws synchronously", async () => {
    const cache = setup();
    await cache.get("a", async () => "old");
    const offline = vi.fn(() => {
      throw Error("down");
    });
    now = 179999;
    expect(await cache.get("a", offline)).toBe("old");
    expect(offline).toHaveBeenCalledTimes(1);
    now = 180000;
    await expect(cache.get("a", offline)).rejects.toThrow("down");
    expect(offline).toHaveBeenCalledTimes(2);
  });
  it("keeps the original deadline after a rejected background refresh without a waiter", async () => {
    const cache = setup();
    await cache.get("a", async () => "original");
    now = 150010;
    const request = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await cache.get("a", request)).toBe("original");
    expect(request).toHaveBeenCalledTimes(1);
    now = 180000;
    await expect(cache.get("a", request)).rejects.toThrow("offline");
    await expect(cache.get("a", async () => "new")).resolves.toBe("new");
  });
  it("does not let a pre-clear result replace or detach a newer load", async () => {
    const cache = setup();
    let old!: (s: string) => void, current!: (s: string) => void;
    const pending = cache.get(
      "a",
      () =>
        new Promise((r) => {
          old = r;
        }),
    );
    cache.clear();
    const next = cache.get(
      "a",
      () =>
        new Promise((r) => {
          current = r;
        }),
    );
    old("stale");
    await pending;
    const join = cache.get("a", async () => "unnecessary");
    current("fresh");
    expect(await Promise.all([next, join])).toEqual(["fresh", "fresh"]);
  });
});
