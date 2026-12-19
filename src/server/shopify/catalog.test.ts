// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  fetchSeriesPreview,
  fetchShopifyCollectionProducts,
  fetchShopifyCollections,
  fetchShopifyProductsOutsideCollections,
  listShopifyProducts,
} from "./catalog";

function mockFetch(json: unknown, ok = true): typeof fetch {
  // Fixtures model a single Shopify variant; min-price-era fields are retained below for readable expectations.
  const complete = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const n = value as Record<string, any>;
    if (n.handle && n.priceRange) {
      n.tags ??= [];
      if (!n.variants?.nodes?.length)
        n.variants = { nodes: [{ id: `gid://shopify/ProductVariant/${n.handle}`, sku: null }] };
      for (const v of n.variants.nodes) {
        v.price = n.priceRange.minVariantPrice;
        v.availableForSale ??= n.availableForSale;
      }
    }
    if (Array.isArray(n.nodes)) n.pageInfo = { hasNextPage: false, endCursor: null };
    Object.values(n).forEach((v) => {
      if (Array.isArray(v)) v.forEach(complete);
      else complete(v);
    });
  };
  complete(json);
  return vi.fn().mockResolvedValue({ ok, json: async () => json }) as unknown as typeof fetch;
}

it("keeps the global collection pool even when previewing a market with fewer entries", async () => {
  const global = ["frontpage", "offy-bags"].map((handle, i) => ({
    id: "gid://shopify/Collection/" + (i + 1),
    handle,
    title: handle,
    description: "",
  }));
  const preview = mockFetch({
    data: {
      collections: { nodes: [{ ...global[0], products: { nodes: [{ handle: "blossom" }] } }] },
      products: {
        nodes: [
          {
            handle: "blossom",
            title: "Blossom",
            availableForSale: true,
            featuredImage: null,
            priceRange: { minVariantPrice: { amount: "1500.00", currencyCode: "THB" } },
          },
        ],
      },
    },
  });
  const catalog = mockFetch({ data: { collections: { nodes: global } } });
  const request: typeof fetch = vi.fn((url, init) => {
    const { query } = JSON.parse(String(init?.body));
    expect(query).toMatch(/^query /);
    return query.includes("SeriesPreview") ? preview(url, init) : catalog(url, init);
  });
  const { entries, items, all } = await fetchSeriesPreview("TH", request);
  expect(entries.map((e) => e.handle)).toEqual(["frontpage", "offy-bags"]);
  expect(items.get(global[0].id)).toEqual(["blossom"]);
  expect(items.get(global[1].id)).toEqual([]);
  expect(all[0]).toMatchObject({ handle: "blossom", currency: "THB" });
});

describe("listShopifyProducts", () => {
  it("carries the restocking status in the collection reads used for bag hydration", async () => {
    const item = {
      handle: "test-product",
      title: "Test product",
      featuredImage: null,
      availableForSale: true,
      productStatus: { type: "single_line_text_field", value: "restocking" },
      expectedShipDate: { type: "date", value: "2026-12-30" },
      priceRange: { minVariantPrice: { amount: "43.90", currencyCode: "USD" } },
    };
    const f = mockFetch({ data: { collectionByHandle: { products: { nodes: [item] } } } });
    expect(await fetchShopifyCollectionProducts("frontpage", "US", f)).toMatchObject([
      {
        handle: "test-product",
        available: true,
        purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" },
      },
    ]);
    const { query } = JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body));
    expect(query).toMatch(/metafield\(namespace:\s*"custom",\s*key:\s*"product_status"\)/);
    expect(query).toMatch(/metafield\(namespace:\s*"custom",\s*key:\s*"expected_ship_date"\)/);
  });

  it("retains a Shopify release schedule in collection products", async () => {
    const item = {
      handle: "snow-white",
      title: "SNOW WHITE",
      tags: ["limit-1-per-order"],
      featuredImage: null,
      availableForSale: true,
      comingSoon: { type: "boolean", value: "true" },
      releaseDate: { type: "date_time", value: "2026-11-30T18:00:00Z" },
      priceRange: { minVariantPrice: { amount: "43.90", currencyCode: "USD" } },
    };
    const f = mockFetch({ data: { collectionByHandle: { products: { nodes: [item] } } } });
    expect(await fetchShopifyCollectionProducts("frontpage", "US", f)).toMatchObject([
      { handle: "snow-white", releaseAt: "2026-11-30T18:00:00.000Z", maxQuantityPerOrder: 1 },
    ]);
    expect(String(vi.mocked(f).mock.calls[0][1]?.body)).toContain("coming_soon");
    expect(JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body)).query).toMatch(/\btags\b/);
  });

  it("maps published products (handle/title/price/image/available)", async () => {
    const f = mockFetch({
      data: {
        products: {
          nodes: [
            {
              handle: "offy_redrush",
              title: "offy_redrush",
              availableForSale: true,
              featuredImage: { url: "https://cdn.shopify.com/a.jpg" },
              priceRange: { minVariantPrice: { amount: "0.13", currencyCode: "USD" } },
            },
            {
              handle: "no-image",
              title: "No Image",
              availableForSale: false,
              featuredImage: null,
              priceRange: { minVariantPrice: { amount: "12.00", currencyCode: "USD" } },
            },
          ],
        },
      },
    });

    const items = await listShopifyProducts(f);
    expect(items).toEqual([
      {
        handle: "offy_redrush",
        title: "offy_redrush",
        priceCents: 13,
        currency: "USD",
        image: "https://cdn.shopify.com/a.jpg",
        available: true,
      },
      {
        handle: "no-image",
        title: "No Image",
        priceCents: 1200,
        currency: "USD",
        image: null,
        available: false,
      },
    ]);
  });

  it("returns an empty array when Shopify has no products", async () => {
    const items = await listShopifyProducts(mockFetch({ data: { products: { nodes: [] } } }));
    expect(items).toEqual([]);
  });

  it("throws on a non-OK HTTP response (so the page can fall back to local)", async () => {
    await expect(listShopifyProducts(mockFetch({}, false))).rejects.toThrow();
  });

  it("asks Shopify for the visitor's market and keeps one cache key per country", async () => {
    // 缓存串味是本文件开头记录的线上事故:同 URL 不同 body 会被 Next 的数据缓存
    // 复用。按国家查询时,国家必须同时进 URL 缓存键与 @inContext 字面量,否则
    // 香港访客会拿到美国市场的 USD 金额。
    const f = mockFetch({ data: { products: { nodes: [] } } });
    await listShopifyProducts(f, "gb");
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toContain("ck=products-list%3AGB");
    expect(String(init.body)).toContain("@inContext(country: GB)");
  });
});

describe("fetchShopifyCollections", () => {
  it("reads the collection cover and its dimensions from Shopify", async () => {
    const image = { url: "https://cdn.shopify.com/season.jpg", width: 1105, height: 1424 };
    const f = mockFetch({
      data: {
        collections: {
          nodes: [
            {
              id: "gid://shopify/Collection/3",
              handle: "limited-christmas-edition",
              title: "Holiday collection",
              image,
            },
          ],
        },
      },
    });
    expect(await fetchShopifyCollections(f)).toMatchObject([{ image }]);
    expect(String(vi.mocked(f).mock.calls[0][1]?.body)).toContain("image { url width height }");
  });

  it("maps live collections (handle/title/description)", async () => {
    const f = mockFetch({
      data: {
        collections: {
          nodes: [
            {
              id: "gid://shopify/Collection/1",
              handle: "frontpage",
              title: "OFFY Princess Series",
              description: "A bespoke wardrobe.",
            },
            {
              id: "gid://shopify/Collection/2",
              handle: "outdoor-sporty系列",
              title: "OFFY Streetwear Series",
              description: "Unfiltered attitude.",
            },
          ],
        },
      },
    });
    const items = await fetchShopifyCollections(f);
    expect(items).toEqual([
      {
        id: "gid://shopify/Collection/1",
        handle: "frontpage",
        title: "OFFY Princess Series",
        description: "A bespoke wardrobe.",
      },
      {
        id: "gid://shopify/Collection/2",
        handle: "outdoor-sporty系列",
        title: "OFFY Streetwear Series",
        description: "Unfiltered attitude.",
      },
    ]);
  });

  it("throws on a non-OK HTTP response", async () => {
    await expect(fetchShopifyCollections(mockFetch({}, false))).rejects.toThrow();
  });

  it("throws on a GraphQL error payload", async () => {
    await expect(
      fetchShopifyCollections(mockFetch({ errors: [{ message: "boom" }] })),
    ).rejects.toThrow();
  });
});

describe("fetchShopifyCollectionProducts", () => {
  it("maps the live product roster of a collection, including variant id", async () => {
    const f = mockFetch({
      data: {
        collectionByHandle: {
          title: "OFFY Streetwear Series",
          products: {
            nodes: [
              {
                handle: "noir",
                title: "NOIR",
                createdAt: "2026-09-01T00:00:00Z",
                availableForSale: true,
                featuredImage: { url: "https://cdn.shopify.com/noir.jpg" },
                priceRange: { minVariantPrice: { amount: "45.00", currencyCode: "USD" } },
                variants: { nodes: [{ id: "gid://shopify/ProductVariant/1", sku: "CLUB-28" }] },
              },
              {
                handle: "ease",
                title: "EASE",
                availableForSale: false,
                featuredImage: null,
                priceRange: { minVariantPrice: { amount: "0", currencyCode: "USD" } },
                variants: { nodes: [] },
              },
            ],
          },
        },
      },
    });

    const items = await fetchShopifyCollectionProducts("outdoor-sporty系列", "US", f);
    expect(items).toEqual([
      {
        handle: "noir",
        title: "NOIR",
        priceCents: 4500,
        currency: "USD",
        image: "https://cdn.shopify.com/noir.jpg",
        available: true,
        variantId: "gid://shopify/ProductVariant/1",
        sku: "CLUB-28",
        createdAt: "2026-09-01T00:00:00Z",
      },
      {
        handle: "ease",
        title: "EASE",
        priceCents: 0,
        currency: "USD",
        image: null,
        available: false,
        variantId: "gid://shopify/ProductVariant/ease",
        sku: null,
        createdAt: null,
      },
    ]);
  });

  it("returns an empty array when the collection has no products", async () => {
    const items = await fetchShopifyCollectionProducts(
      "frontpage",
      "US",
      mockFetch({ data: { collectionByHandle: { title: "x", products: { nodes: [] } } } }),
    );
    expect(items).toEqual([]);
  });

  it("distinguishes a confirmed missing collection from an incomplete response", async () => {
    await expect(
      fetchShopifyCollectionProducts(
        "nope",
        "US",
        mockFetch({ data: { collectionByHandle: null } }),
      ),
    ).rejects.toMatchObject({ name: "ShopifyCollectionNotFoundError" });
    await expect(
      fetchShopifyCollectionProducts("nope", "US", mockFetch({ data: {} })),
    ).rejects.toMatchObject({ name: "CatalogUnavailableError" });
  });

  it("throws on a non-OK HTTP response", async () => {
    await expect(
      fetchShopifyCollectionProducts("frontpage", "US", mockFetch({}, false)),
    ).rejects.toThrow();
  });

  it("keeps collection + country in the cache key so one series' market prices cannot leak into another's", async () => {
    const f = mockFetch({ data: { collectionByHandle: { title: "x", products: { nodes: [] } } } });
    await fetchShopifyCollectionProducts("frontpage", "hk", f);
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toContain("ck=collection-products%3Afrontpage%3AHK");
    expect(String(init.body)).toContain("@inContext(country: HK)");
  });
});

/** 全店商品节点(含 `collections` 归属),用于"不在任何系列里"的过滤测试。 */
function productNode(
  handle: string,
  createdAt: string | null,
  collectionHandles: string[],
  amount = "20.00",
) {
  return {
    handle,
    title: handle.toUpperCase(),
    createdAt,
    availableForSale: true,
    featuredImage: { url: `https://cdn.shopify.com/${handle}.jpg` },
    priceRange: { minVariantPrice: { amount, currencyCode: "USD" } },
    variants: { nodes: [{ id: `gid://shopify/ProductVariant/${handle}`, sku: null }] },
    collections: { nodes: collectionHandles.map((h) => ({ handle: h })) },
  };
}

describe("fetchShopifyProductsOutsideCollections", () => {
  const TRACKED = ["frontpage", "outdoor-sporty系列", "趣味生活系列"];

  it("returns only the published products that belong to none of the tracked collections, newest first", async () => {
    // 线上实测(2026-10):全店 35 款已发布商品,其中 offy-tote-bag / offy-sticker-sheet
    // 的 collections 为空 —— 它们靠 collectionByHandle 永远查不到。
    const f = mockFetch({
      data: {
        products: {
          nodes: [
            // 故意按"旧→新"返回,验证函数自己按 createdAt 降序排
            productNode("offy-sticker-sheet", "2026-09-26T19:08:16Z", []),
            productNode("swan-princess", "2026-09-22T22:03:56Z", ["frontpage"]),
            productNode("offy-tote-bag", "2026-10-09T07:09:24Z", []),
            productNode("noir", "2026-09-01T00:00:00Z", ["outdoor-sporty系列", "趣味生活系列"]),
          ],
        },
      },
    });

    const items = await fetchShopifyProductsOutsideCollections(TRACKED, "US", f);

    expect(items.map((i) => i.handle)).toEqual(["offy-tote-bag", "offy-sticker-sheet"]);
    // 结算/加购需要的字段一个都不能少(贴纸$1、帆布包$20 都是真实在售商品)
    expect(items[0]).toEqual({
      handle: "offy-tote-bag",
      title: "OFFY-TOTE-BAG",
      priceCents: 2000,
      currency: "USD",
      image: "https://cdn.shopify.com/offy-tote-bag.jpg",
      available: true,
      variantId: "gid://shopify/ProductVariant/offy-tote-bag",
      sku: null,
      createdAt: "2026-10-09T07:09:24Z",
    });
  });

  it("treats a product with no createdAt as the oldest (sorted last)", async () => {
    const f = mockFetch({
      data: {
        products: {
          nodes: [
            productNode("no-date", null, []),
            productNode("dated", "2026-05-01T00:00:00Z", []),
          ],
        },
      },
    });
    const items = await fetchShopifyProductsOutsideCollections(TRACKED, "US", f);
    expect(items.map((i) => i.handle)).toEqual(["dated", "no-date"]);
  });

  it("asks Shopify for the visitor's market and keeps one cache key per country", async () => {
    const f = mockFetch({ data: { products: { nodes: [] } } });
    await fetchShopifyProductsOutsideCollections(TRACKED, "gb", f);
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toContain("products-outside-collections%3AGB");
    expect(String(init.body)).toContain("@inContext(country: GB)");
  });

  it("throws on a non-OK HTTP response (so the caller can degrade instead of shipping a wrong list)", async () => {
    await expect(
      fetchShopifyProductsOutsideCollections(TRACKED, "US", mockFetch({}, false)),
    ).rejects.toThrow();
  });
});
it("reads stable product identity and display-only alongside the collection, not the variant id", async () => {
  const item = {
    id: "gid://shopify/Product/123",
    handle: "current",
    title: "Current",
    displayOnly: { value: "true" },
    featuredImage: null,
    availableForSale: true,
    priceRange: { minVariantPrice: { amount: "43.90", currencyCode: "USD" } },
  };
  const f = mockFetch({ data: { collectionByHandle: { products: { nodes: [item] } } } });
  expect(await fetchShopifyCollectionProducts("frontpage", "US", f)).toMatchObject([
    { productId: item.id, displayOnly: true },
  ]);
  expect(String(vi.mocked(f).mock.calls[0][1]?.body)).toContain("display_only");
});
