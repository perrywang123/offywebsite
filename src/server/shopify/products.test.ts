// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { fetchProductData } from "./products";

it("reads the gift's Shopify Style order, image, inventory and market prices", async () => {
  const style = (id: string, value: string, currentlyNotInStock = false) => ({
    id: `gid://shopify/ProductVariant/${id}`,
    selectedOptions: [{ name: "Style", value }],
    image: { url: `https://cdn.shopify.com/${id}.jpg` },
    currentlyNotInStock,
    availableForSale: true,
    price: { amount: "0.00", currencyCode: "CNY" },
  });
  const f = mockFetch({
    data: {
      product: {
        title: "Gift with purchase",
        availableForSale: true,
        options: [{ name: "Style", values: ["Sleeping", "Daydreaming"] }],
        images: { nodes: [] },
        collections: { nodes: [{ handle: "a", id: "gid://shopify/Collection/1" }] },
        variants: { nodes: [style("20", "Daydreaming", true), style("10", "Sleeping")] },
      },
    },
  });
  expect(await fetchProductData("offy-illustrated-tote-bag", f, "CN")).toMatchObject({
    collectionIds: ["gid://shopify/Collection/1"],
    toteGift: {
      optionName: "Style",
      styles: [
        {
          id: "gid://shopify/ProductVariant/10",
          name: "Sleeping",
          image: "https://cdn.shopify.com/10.jpg",
          available: true,
          priceCents: 0,
          currency: "CNY",
        },
        { id: "gid://shopify/ProductVariant/20", name: "Daydreaming", available: false },
      ],
    },
  });
  expect(JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body)).query).toContain(
    "selectedOptions",
  );
});

function mockFetch(json: unknown, ok = true): typeof fetch {
  const complete = (v: unknown): void => {
    if (!v || typeof v !== "object") return;
    const n = v as {
      id?: string;
      tags?: string[];
      title?: string;
      nodes?: unknown[];
      pageInfo?: unknown;
      availableForSale?: boolean;
      variants?: { nodes: Array<{ availableForSale?: boolean }> };
    };
    if (n.title && n.variants) {
      n.id ??= "gid://shopify/Product/1";
      n.tags ??= [];
      for (const variant of n.variants.nodes) variant.availableForSale ??= n.availableForSale;
    }
    if (n.nodes) n.pageInfo = { hasNextPage: false, endCursor: null };
    Object.values(n).forEach((x) => (Array.isArray(x) ? x.forEach(complete) : complete(x)));
  };
  complete(json);

  return vi.fn().mockResolvedValue({
    ok,
    json: async () => json,
  }) as unknown as typeof fetch;
}

describe("fetchProductData", () => {
  it("reuses a single market response for a real Shopify product view and skips partial telemetry", async () => {
    for (const vendor of ["OFFY", "", undefined]) {
      const f = mockFetch({
        data: {
          product: {
            title: "MINT",
            vendor,
            availableForSale: true,
            images: { nodes: [] },
            collections: { nodes: [] },
            variants: {
              nodes: [
                {
                  id: "gid://shopify/ProductVariant/2",
                  title: "Green",
                  price: { amount: "37.90", currencyCode: "GBP" },
                },
              ],
            },
          },
        },
      });
      const result = await fetchProductData("mint", f, "GB");
      expect(f).toHaveBeenCalledTimes(1);
      const query = JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body)).query;
      expect(query).toMatch(/\bvendor\b/);
      expect(query).toMatch(/variants\(first:1\)\s*\{\s*nodes\s*\{[^}]*\btitle\b/);
      expect(result).toMatchObject({ available: true, priceCents: 3790, currency: "GBP" });
      if (vendor) {
        expect(result?.shopifyView).toMatchObject({
          id: "gid://shopify/Product/1",
          title: "MINT",
          vendor,
          variantId: "gid://shopify/ProductVariant/2",
          variantTitle: "Green",
          price: { amount: "37.90", currencyCode: "GBP" },
          quantity: 1,
        });
      } else expect(result?.shopifyView).toBeUndefined();
    }
  });
  it.each([
    [
      " Restocking ",
      "single_line_text_field",
      "2026-12-30",
      { kind: "restocking", expectedShipDate: "2026-12-30" },
    ],
    ["REDSTOCKING", "single_line_text_field", "2027-02-30", { kind: "restocking" }],
    ["ON-HOLD", "single_line_text_field", "2026-12-30", { kind: "on-hold" }],
    [" On Hold ", "single_line_text_field", "2026-12-30", { kind: "on-hold" }],
    ["pre-order", "single_line_text_field", "2027-01-07", undefined],
    ["preorder", "single_line_text_field", undefined, undefined],
    ["in_stock", "single_line_text_field", "2026-12-30", undefined],
    ["restocking", "boolean", "2026-12-30", undefined],
  ])(
    "reads Shopify status %s and validates its date without changing raw stock",
    async (value, type, date, expected) => {
      const f = mockFetch({
        data: {
          product: {
            title: "Test product",
            availableForSale: true,
            productStatus: { type, value },
            expectedShipDate: { type: "date", value: date },
            collections: { nodes: [] },
            images: { nodes: [] },
            variants: {
              nodes: [
                {
                  id: "v",
                  currentlyNotInStock: true,
                  price: { amount: "43.90", currencyCode: "USD" },
                },
              ],
            },
          },
        },
      });
      const product = await fetchProductData("test-product", f, "US");
      expect(product?.available).toBe(true);
      expect(product?.purchaseStatus).toEqual(expected);
      const { query } = JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body));
      expect(query).toMatch(/metafield\(namespace:\s*"custom",\s*key:\s*"product_status"\)/);
      expect(query).toContain("expected_ship_date");
    },
  );

  it.each([
    ["10-15 calendar days", "single_line_text_field", "10–15 calendar days"],
    [
      " * Estimated delivery within 7-10 business days of placing your order. ",
      "single_line_text_field",
      "7–10 business days",
    ],
    ["   ", "single_line_text_field", undefined],
    ["10–15 calendar days", "boolean", undefined],
    ["2026-12-30", "date", undefined],
    ["a".repeat(200), "single_line_text_field", undefined],
  ])(
    "reads custom.estimated_delivery metafield %j (%s) safely without failing product reads",
    async (value, type, expected) => {
      const f = mockFetch({
        data: {
          product: {
            title: "Mint Breeze",
            availableForSale: true,
            estimatedDelivery: { type, value },
            collections: { nodes: [] },
            images: { nodes: [] },
            variants: {
              nodes: [{ id: "v", price: { amount: "45.90", currencyCode: "USD" } }],
            },
          },
        },
      });
      const product = await fetchProductData("mint-breeze", f, "US");
      expect(product?.estimatedDelivery).toBe(expected);
      const { query } = JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body));
      expect(query).toMatch(/metafield\(namespace:\s*"custom",\s*key:\s*"estimated_delivery"\)/);
    },
  );

  it("reads the exact per-order limit tag and Shopify product ID", async () => {
    const product = {
      id: "gid://shopify/Product/1",
      title: "MERRY OFFY",
      availableForSale: true,
      collections: { nodes: [] },
      images: { nodes: [] },
      variants: { nodes: [{ id: "v", price: { amount: "43.90", currencyCode: "USD" } }] },
    };
    const f = mockFetch({ data: { product: { ...product, tags: ["limit-1-per-order"] } } });
    expect(await fetchProductData("merry-offy", f)).toMatchObject({
      productId: "gid://shopify/Product/1",
      maxQuantityPerOrder: 1,
    });
    expect(JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body)).query).toMatch(/\btags\b/);

    const untagged = mockFetch({ data: { product: { ...product, tags: ["limited-edition"] } } });
    expect((await fetchProductData("merry-offy", untagged))?.maxQuantityPerOrder).toBeUndefined();
  });

  it.each([
    ["true", { type: "date_time", value: "2026-11-30T13:00:00-05:00" }, "2026-11-30T18:00:00.000Z"],
    ["true", { type: "date_time", value: "2026-11-30T18:00:00" }, "2026-11-30T18:00:00.000Z"],
    ["true", { type: "date_time", value: "2026-02-30T13:00:00Z" }, null],
    ["true", null, null],
    ["false", { type: "date_time", value: "2026-11-30T18:00:00Z" }, undefined],
  ])(
    "reads Shopify Coming soon=%s and validates its release date",
    async (flag, releaseDate, expected) => {
      const f = mockFetch({
        data: {
          product: {
            title: "SNOW WHITE",
            availableForSale: false,
            comingSoon: { type: "boolean", value: flag },
            releaseDate,
            collections: { nodes: [] },
            images: { nodes: [] },
            variants: { nodes: [{ id: "v", price: { amount: "43.90", currencyCode: "USD" } }] },
          },
        },
      });
      expect((await fetchProductData("snow-white", f, "US"))?.releaseAt).toBe(expected);
      const { query } = JSON.parse(vi.mocked(f).mock.calls[0][1]!.body as string);
      expect(query).toMatch(/metafield\(namespace:\s*"custom",\s*key:\s*"coming_soon"\)/);
      expect(query).toMatch(/metafield\(namespace:\s*"custom",\s*key:\s*"release_date"\)/);
    },
  );

  it.each([
    { title: "SEO title", description: "SEO summary" },
    { title: null, description: null },
  ])("reads Shopify SEO independently of the commercial facts: %j", async (seo) => {
    const f = mockFetch({
      data: {
        product: {
          title: "REAL TITLE",
          description: "Real description",
          seo,
          availableForSale: true,
          images: { nodes: [] },
          collections: { nodes: [] },
          variants: {
            nodes: [{ id: "live-variant", price: { amount: "37.90", currencyCode: "GBP" } }],
          },
        },
      },
    });
    const data = await fetchProductData("real", f, "GB");
    expect(data?.seo).toEqual(seo);
    expect(data).toMatchObject({
      title: "REAL TITLE",
      priceCents: 3790,
      currency: "GBP",
      variantId: "live-variant",
      available: true,
    });
    expect(JSON.parse(vi.mocked(f).mock.calls[0][1]!.body as string).query).toMatch(
      /seo\s*\{\s*title\s+description\s*\}/,
    );
  });
  it("parses title/description/images/price/variantId/available/collections from the product(handle) response", async () => {
    const f = mockFetch({
      data: {
        product: {
          title: "offy_redrush",
          updatedAt: "2026-12-18T12:00:00Z",
          description: "A cool sporty Offy.",
          descriptionHtml: "<p><b>A cool sporty Offy.</b></p><p><span>Body copy here.</span></p>",
          availableForSale: true,
          images: {
            nodes: [
              { url: "https://cdn.shopify.com/a.jpg", altText: "Neon Rush front" },
              { url: "https://cdn.shopify.com/b.jpg", altText: null },
            ],
          },
          // @inContext(US) 下返回 USD 价
          variants: {
            nodes: [
              {
                id: "gid://shopify/ProductVariant/1",
                sku: "NEON-RUSH-01",
                price: { amount: "45.0", currencyCode: "USD" },
              },
            ],
          },
          collections: { nodes: [{ handle: "outdoor-sporty系列" }] },
        },
      },
    });

    const data = await fetchProductData("offy_redrush", f);
    expect(data).toEqual({
      productId: "gid://shopify/Product/1",
      title: "offy_redrush",
      updatedAt: "2026-12-18T12:00:00Z",
      description: "A cool sporty Offy.",
      descriptionBlocks: [
        { text: "A cool sporty Offy.", bold: true },
        { text: "Body copy here.", bold: false },
      ],
      images: ["https://cdn.shopify.com/a.jpg", "https://cdn.shopify.com/b.jpg"],
      imageAlts: ["Neon Rush front", null],
      priceCents: 4500,
      currency: "USD",
      variantId: "gid://shopify/ProductVariant/1",
      available: true,
      collectionHandles: ["outdoor-sporty系列"],
      sku: "NEON-RUSH-01",
    });
    const { query } = JSON.parse(String(vi.mocked(f).mock.calls[0][1]?.body));
    expect(query).toContain("altText");
    expect(query).toContain("updatedAt");
  });

  it("returns empty descriptionBlocks when descriptionHtml is missing", async () => {
    const f = mockFetch({
      data: {
        product: {
          title: "x",
          description: "",
          availableForSale: true,
          collections: { nodes: [] },
          images: { nodes: [] },
          variants: { nodes: [{ id: "v", price: { amount: "0", currencyCode: "USD" } }] },
        },
      },
    });
    const data = await fetchProductData("x", f);
    expect(data?.descriptionBlocks).toEqual([]);
  });

  it("rejects missing required facts instead of inventing availability or price", async () => {
    await expect(
      fetchProductData(
        "x",
        mockFetch({
          data: { product: { title: "x", images: { nodes: [] }, variants: { nodes: [] } } },
        }),
      ),
    ).rejects.toThrow();
  });

  it("falls back to null sku when the variant's sku is an empty string (unset in Shopify)", async () => {
    const f = mockFetch({
      data: {
        product: {
          title: "x",
          description: "",
          availableForSale: true,
          collections: { nodes: [] },
          images: { nodes: [] },
          variants: { nodes: [{ id: "v", sku: "", price: { amount: "0", currencyCode: "USD" } }] },
        },
      },
    });
    const data = await fetchProductData("x", f);
    expect(data?.sku).toBeNull();
  });

  it("surfaces availableForSale: false (sold out / unpublished)", async () => {
    const f = mockFetch({
      data: {
        product: {
          title: "x",
          description: "",
          collections: { nodes: [] },
          availableForSale: false,
          images: { nodes: [] },
          variants: { nodes: [{ id: "v", price: { amount: "0", currencyCode: "USD" } }] },
        },
      },
    });
    const data = await fetchProductData("x", f);
    expect(data?.available).toBe(false);
  });

  it("returns null when the product is missing", async () => {
    const data = await fetchProductData("nope", mockFetch({ data: { product: null } }));
    expect(data).toBeNull();
  });

  it("throws on a non-OK HTTP response", async () => {
    await expect(fetchProductData("x", mockFetch({}, false))).rejects.toThrow();
  });

  it("prices by the visitor's market: country goes into both @inContext and the cache key", async () => {
    const f = mockFetch({
      data: {
        product: {
          title: "NOIR",
          availableForSale: true,
          images: { nodes: [] },
          variants: { nodes: [{ id: "v", price: { amount: "37.9", currencyCode: "GBP" } }] },
          collections: { nodes: [] },
        },
      },
    });
    const data = await fetchProductData("noir", f, "gb");
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toContain("ck=product:noir:GB");
    expect(String(init.body)).toContain("@inContext(country: GB)");
    expect(data?.priceCents).toBe(3790);
    expect(data?.currency).toBe("GBP");
  });
});
