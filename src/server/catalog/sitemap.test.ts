// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/catalog/live", () => ({
  getLiveSeriesList: vi.fn(),
}));
vi.mock("@/server/shopify/catalog", () => ({
  listShopifyProducts: vi.fn(),
}));
import { getLiveSeriesList } from "@/server/catalog/live";
import { listShopifyProducts, type ShopifyListItem } from "@/server/shopify/catalog";
import { sitemapEntries } from "./sitemap";

const item = (handle: string, extra: Partial<ShopifyListItem> = {}): ShopifyListItem => ({
  handle,
  title: handle.toUpperCase(),
  priceCents: 4590,
  currency: "USD",
  image: `https://cdn.shopify.com/${handle}.jpg`,
  available: true,
  ...extra,
});

describe("sitemapEntries", () => {
  beforeEach(() => {
    vi.mocked(listShopifyProducts).mockReset().mockResolvedValue([]);
    vi.mocked(getLiveSeriesList).mockReset().mockResolvedValue([]);
  });

  it("uses canonical language links for static pages, regional products and both indexed gifts", async () => {
    vi.mocked(listShopifyProducts).mockResolvedValue([
      item("swan-princess"),
      item("offy-illustrated-tote-bag"),
    ]);
    const entries = await sitemapEntries();
    expect(entries.map((e) => new URL(e.url).pathname)).toEqual(
      expect.arrayContaining(["/products/swan-princess", "/products/offy-illustrated-tote-bag"]),
    );
    for (const e of entries)
      expect(e.alternates?.languages).toEqual({ en: e.url, "x-default": e.url });
  });

  it("lists both the stable About entry and the independently addressable story", async () => {
    const urls = (await sitemapEntries()).map((entry) => new URL(entry.url).pathname);
    expect(urls).toContain("/about");
    expect(urls).toContain("/our-story");
    expect(urls.filter((url) => url === "/our-story")).toHaveLength(1);
  });

  it("aggregates regional products across target markets without duplicates, excludes untitled-* drafts, and carries images and lastModified", async () => {
    vi.mocked(listShopifyProducts).mockImplementation(async (_fetchImpl, country) => {
      if (country === "US") {
        return [
          item("mint-breeze", { updatedAt: "2026-12-18T10:00:00Z" }),
          item("untitled-nov-22-at-12-31-am"),
        ];
      }
      if (country === "GB") {
        return [item("mint-breeze"), item("noir", { updatedAt: "2026-12-19T08:00:00Z" })];
      }
      return [];
    });

    const entries = await sitemapEntries();
    const byPath = new Map(entries.map((e) => [new URL(e.url).pathname, e]));
    expect(byPath.has("/products/mint-breeze")).toBe(true);
    expect(byPath.has("/products/noir")).toBe(true);
    expect(byPath.has("/products/untitled-nov-22-at-12-31-am")).toBe(false);
    expect(entries.filter((e) => new URL(e.url).pathname === "/products/mint-breeze")).toHaveLength(
      1,
    );
    expect(byPath.get("/products/mint-breeze")).toMatchObject({
      lastModified: "2026-12-18T10:00:00Z",
      image: "https://cdn.shopify.com/mint-breeze.jpg",
      imageTitle: "MINT-BREEZE",
    });
  });

  it("fails closed when the primary market fails, while tolerating secondary market failure", async () => {
    vi.mocked(listShopifyProducts).mockImplementation(async (_fetchImpl, country) => {
      if (country === "GB") throw new Error("timeout");
      return [item("mint-breeze")];
    });
    const ok = await sitemapEntries();
    expect(ok.some((e) => new URL(e.url).pathname === "/products/mint-breeze")).toBe(true);

    vi.mocked(listShopifyProducts).mockImplementation(async (_fetchImpl, country) => {
      if (country === "US") throw new Error("primary down");
      return [];
    });
    await expect(sitemapEntries()).rejects.toThrow("primary down");
  });
});
