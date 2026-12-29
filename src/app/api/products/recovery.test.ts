// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";
import { fetchShopifyCollectionProducts } from "@/server/shopify/catalog";

vi.mock("@/lib/env", () => ({
  env: {
    SHOPIFY_MARKET_COUNTRY: "US",
    SHOPIFY_STORE_DOMAIN: "fixture.myshopify.com",
    SHOPIFY_STOREFRONT_TOKEN: "secret-fixture",
    SHOPIFY_API_VERSION: "2026-07",
  },
  shopifyOrigin: () => "https://fixture.myshopify.com",
}));
vi.mock("@/lib/geo", () => ({ pickCountry: (h: Headers) => h.get("market") || "US" }));
vi.mock("@/server/series-navigation/store", () => ({ publishedSeries: () => [] }));

const request = (market = "US") =>
  new Request("https://isoffy.com/api/products", { headers: { market } });
const summary = () => JSON.stringify(vi.mocked(console.warn).mock.calls);

function setup(
  fault: (call: number, market: string) => Response | undefined,
  targets = ["frontpage"],
) {
  const counts = new Map<string, number>();
  const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
    const { query, variables } = JSON.parse(String(init.body));
    const market = query.match(/country:\s*([A-Z]{2})/)[1] as string;
    const page = { nodes: [] as unknown[], pageInfo: { hasNextPage: false, endCursor: null } };
    if (query.startsWith("query Collections("))
      return Response.json({ data: { collections: page } });
    if (query.startsWith("query ProductsOutsideCollections("))
      return Response.json({ data: { products: page } });
    if (targets.includes(variables.handle)) {
      const n = (counts.get(market) ?? 0) + 1;
      counts.set(market, n);
      const failure = fault(n, market);
      if (failure) return failure;
      page.nodes.push({
        handle: "real-product",
        title: "Product",
        tags: [],
        availableForSale: true,
        featuredImage: null,
        variants: {
          nodes: [
            {
              id: "gid://shopify/ProductVariant/1",
              availableForSale: true,
              price: { amount: "24.50", currencyCode: market === "GB" ? "GBP" : "USD" },
            },
          ],
        },
      });
    }
    return Response.json({ data: { collectionByHandle: { products: page } } });
  });
  vi.stubGlobal("fetch", fetcher);
  return { fetcher, counts };
}
beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("retries only the failed query, scoped independently to each bag market", async () => {
  const { fetcher, counts } = setup((n, m) => {
    if (n === 1) {
      if (m === "GB") throw new TypeError("secret-fixture private transport details");
      return new Response(null, { status: 503 });
    }
  });
  const [us, gb] = await Promise.all([GET(request()), GET(request("GB"))]);
  for (const [res, currency] of [
    [us, "usd"],
    [gb, "gbp"],
  ] as const) {
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      products: [{ price: { currency, amountCents: 2450 } }],
    });
  }
  expect([...counts.values()]).toEqual([2, 2]);
  expect(fetcher).toHaveBeenCalledTimes(14);
  expect(fetcher.mock.calls.every(([, init]) => init.cache === "no-store")).toBe(true);
  expect(summary()).not.toContain("secret-fixture");
});
it("limits a multi-branch outage to one extra read and fails closed", async () => {
  const { fetcher } = setup(
    () => new Response(null, { status: 502 }),
    ["frontpage", "limited-christmas-edition"],
  );
  const res = await GET(request());
  expect(res.status).toBe(503);
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(await res.json()).toEqual({ error: "catalog_unavailable" });
  expect(fetcher.mock.calls.length).toBeLessThanOrEqual(7);
  expect(summary()).toContain("http_5xx");
});
it("reports an exhausted timeout without leaking raw errors", async () => {
  const { counts } = setup(() => {
    throw new DOMException("secret-fixture private path", "TimeoutError");
  });
  expect((await GET(request())).status).toBe(503);
  expect(counts.get("US")).toBe(2);
  expect(summary()).toContain("timeout");
  expect(summary()).not.toMatch(/secret-fixture|private path|myshopify|frontpage/);
});
it.each([
  ["throttled", () => new Response(null, { status: 429 })],
  ["http", () => new Response(null, { status: 401 })],
  ["retry_after", () => new Response(null, { status: 503, headers: { "Retry-After": "5" } })],
  ["graphql", () => Response.json({ errors: [{ message: "secret-fixture" }] })],
  ["invalid", () => Response.json({ data: { badShape: true } })],
] as const)("does not replay %s failures", async (reason, fail) => {
  const { counts } = setup(fail);
  expect((await GET(request())).status).toBe(503);
  expect(counts.get("US")).toBe(1);
  expect(summary()).toContain(reason);
  expect(summary()).not.toMatch(/secret-fixture|frontpage/);
});
it("does not retry collection reads outside the bag endpoint", async () => {
  const { counts } = setup(() => new Response(null, { status: 503 }));
  await expect(fetchShopifyCollectionProducts("frontpage", "US")).rejects.toThrow(
    "catalog_unavailable",
  );
  expect(counts.get("US")).toBe(1);
});

it("does not send another request after the client disconnects", async () => {
  const controller = new AbortController();
  const { counts } = setup(() => {
    controller.abort();
    return new Response(null, { status: 503 });
  });
  expect((await GET(new Request(request(), { signal: controller.signal }))).status).toBe(503);
  expect(counts.get("US")).toBe(1);
});
it("does not spend a retry outside its response budget", async () => {
  const clock = vi.spyOn(performance, "now").mockReturnValue(10);
  const { counts } = setup(() => {
    clock.mockReturnValue(7810);
    return new Response(null, { status: 502 });
  });
  expect((await GET(request())).status).toBe(503);
  expect(counts.get("US")).toBe(1);
});
