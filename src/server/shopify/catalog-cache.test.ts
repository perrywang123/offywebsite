// @vitest-environment node
import { expect, it, vi } from "vitest";
import { fetchShopifyCollections, listShopifyProducts } from "./catalog";
vi.mock("@/lib/env", () => ({
  env: {
    SHOPIFY_STORE_DOMAIN: "test.myshopify.com",
    SHOPIFY_STOREFRONT_TOKEN: "test",
    SHOPIFY_MARKET_COUNTRY: "US",
    SHOPIFY_API_VERSION: "2026-07",
  },
  shopifyOrigin: () => "https://test.myshopify.com",
}));
it("only caches collection structure, never market prices or availability", async () => {
  const pageInfo = { hasNextPage: false, endCursor: null };
  const collections = { data: { collections: { nodes: [], pageInfo } } };
  const remote = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const query = JSON.parse(String(init?.body)).query;
    if (query.includes("query Collections(")) {
      expect(query).not.toMatch(/availableForSale|variants|priceRange|inventory/i);
      return { ok: true, json: async () => collections };
    }
    return { ok: true, json: async () => ({ data: { products: { nodes: [], pageInfo } } }) };
  });
  const time = vi.spyOn(Date, "now").mockReturnValue(1000);
  vi.stubEnv("VITEST", "");
  vi.stubGlobal("fetch", remote);
  try {
    await fetchShopifyCollections();
    time.mockReturnValue(121000);
    await fetchShopifyCollections();
    expect(remote).toHaveBeenCalledTimes(1);
    await listShopifyProducts(fetch, "US");
    await listShopifyProducts(fetch, "US");
    expect(remote).toHaveBeenCalledTimes(3);
    time.mockReturnValue(151000);
    await fetchShopifyCollections();
    expect(remote).toHaveBeenCalledTimes(4);
    for (const [, init] of remote.mock.calls) expect(init?.cache).toBe("no-store");
  } finally {
    time.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
