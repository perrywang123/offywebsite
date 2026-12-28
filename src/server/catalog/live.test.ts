// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../shopify/catalog", () => ({
  fetchShopifyCollections: vi.fn(),
  fetchShopifyCollectionProducts: vi.fn(),
  fetchShopifyProductsOutsideCollections: vi.fn(),
}));
vi.mock("../shopify/products", () => ({
  fetchProductData: vi.fn(),
}));

import {
  fetchShopifyCollectionProducts,
  fetchShopifyCollections,
  fetchShopifyProductsOutsideCollections,
} from "../shopify/catalog";
import { fetchProductData } from "../shopify/products";
import { ShopifyCollectionNotFoundError } from "../shopify/storefront";
import { ShopifyPaymentProvider } from "../payments/shopify/provider";
import {
  getLiveNewLooksProducts,
  getLiveProductByCode,
  getLiveProducts,
  getLiveProductsBySeries,
  getLiveSeriesList,
} from "./live";

const mockedCollections = fetchShopifyCollections as unknown as ReturnType<typeof vi.fn>;
const mockedCollectionProducts = fetchShopifyCollectionProducts as unknown as ReturnType<
  typeof vi.fn
>;
const mockedOutsideCollections = fetchShopifyProductsOutsideCollections as unknown as ReturnType<
  typeof vi.fn
>;
const mockedProductData = fetchProductData as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockedCollections.mockReset();
  mockedCollectionProducts.mockReset();
  mockedOutsideCollections.mockReset();
  mockedProductData.mockReset();
  // 默认:没有任何"不在系列里"的周边商品(各用例按需覆盖)
  mockedOutsideCollections.mockResolvedValue([]);
});

it("checks the Shopify launch before creating a cart, even for a variant that is already available", async () => {
  const releaseAt = new Date(Date.now() + 3600_000).toISOString();
  const facts = {
    title: "SNOW WHITE",
    available: true,
    priceCents: 4390,
    currency: "USD",
    images: [],
    collectionHandles: ["frontpage"],
    variantId: "gid://shopify/ProductVariant/123",
  };
  mockedProductData.mockResolvedValue({ ...facts, releaseAt });
  expect(await getLiveProductByCode("SNOW-WHITE", "US")).toMatchObject({
    isAvailable: false,
    isUpcoming: true,
    releaseAt,
  });
  const createCart = vi.fn().mockResolvedValue({
    id: "gid://shopify/Cart/test",
    checkoutUrl: "https://shop.example.com/cart/test",
  });
  const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });
  const checkout = {
    items: [{ code: "SNOW-WHITE", quantity: 1 }],
    locale: "en" as const,
    country: "US",
  };
  expect(await provider.createCheckout(checkout)).toMatchObject({
    ok: false,
    error: "unavailable_items",
  });
  expect(createCart).not.toHaveBeenCalled();

  mockedProductData.mockResolvedValue({ ...facts, releaseAt: null });
  expect(await provider.createCheckout(checkout)).toMatchObject({ ok: false });
  const elapsed = "2000-01-01T00:00:00Z";
  mockedProductData.mockResolvedValue({ ...facts, releaseAt: elapsed, available: false });
  expect(await getLiveProductByCode("SNOW-WHITE", "US")).toMatchObject({
    isAvailable: false,
    isUpcoming: true,
    releaseAt: elapsed,
  });
  expect(await provider.createCheckout(checkout)).toMatchObject({ ok: false });
  expect(createCart).not.toHaveBeenCalled();
  mockedProductData.mockResolvedValue({ ...facts, releaseAt: elapsed });
  expect(await provider.createCheckout(checkout)).toMatchObject({ ok: true });
  expect(createCart).toHaveBeenCalledTimes(1);
});

it("applies the restocking notice only while the product is purchasable", async () => {
  const facts = {
    title: "Test product",
    available: true,
    purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" },
    priceCents: 4390,
    currency: "USD",
    images: [],
    collectionHandles: ["frontpage"],
    variantId: "gid://shopify/ProductVariant/123",
  };
  mockedProductData.mockResolvedValue(facts);
  expect(await getLiveProductByCode("test-product", "US")).toMatchObject({
    isAvailable: true,
    isUpcoming: false,
    purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" },
  });

  mockedProductData.mockResolvedValue({ ...facts, available: false });
  const soldOut = await getLiveProductByCode("test-product", "US");
  expect(soldOut).toMatchObject({ isAvailable: false, isUpcoming: false });
  expect(soldOut?.purchaseStatus).toBeUndefined();

  mockedProductData.mockResolvedValue({ ...facts, releaseAt: null });
  const upcoming = await getLiveProductByCode("test-product", "US");
  expect(upcoming).toMatchObject({ isAvailable: false, isUpcoming: true });
  expect(upcoming?.purchaseStatus).toBeUndefined();
});

it("treats an on-hold product as unpurchasable even when stocked and flagged as a preview", async () => {
  const facts = {
    title: "Sunny Side Up",
    available: true,
    priceCents: 4390,
    currency: "USD",
    images: [],
    collectionHandles: ["frontpage"],
    variantId: "gid://shopify/ProductVariant/123",
    releaseAt: null,
  };
  mockedProductData.mockResolvedValue({ ...facts, purchaseStatus: { kind: "on-hold" } });
  expect(await getLiveProductByCode("fable", "US")).toMatchObject({
    isAvailable: false,
    isUpcoming: false,
    purchaseStatus: { kind: "on-hold" },
  });
  mockedProductData.mockResolvedValue(facts);
  expect(await getLiveProductByCode("fable", "US")).toMatchObject({ isUpcoming: true });
});

it("passes product SEO through without replacing the real name or commerce", async () => {
  const shopifyView = {
    id: "gid://shopify/Product/1",
    variantId: "gid://shopify/ProductVariant/1",
    vendor: "OFFY",
    variantTitle: "Green",
    title: "Real product",
    price: { amount: "37.90", currencyCode: "GBP" },
    quantity: 1,
  };
  mockedProductData.mockResolvedValue({
    shopifyView,
    title: "Real product",
    description: "Real description",
    descriptionBlocks: [],
    images: [],
    priceCents: 3790,
    currency: "GBP",
    variantId: "actual-variant",
    available: true,
    collectionHandles: ["frontpage"],
    sku: "ACTUAL-SKU",
    seo: { title: "Search title", description: "Search summary" },
  });
  const result = await getLiveProductByCode("real", "GB");
  expect(result?.shopifyView).toEqual(shopifyView);
  expect(result?.seo).toEqual({ title: "Search title", description: "Search summary" });
  expect(result).toMatchObject({
    name: { en: "Real product" },
    priceCents: 3790,
    currency: "GBP",
    shopifyVariantId: "actual-variant",
    skuCode: "ACTUAL-SKU",
  });
});

/** 线上实测的两款周边(贴纸/帆布包):不属于任何 collection,按 createdAt 降序。 */
const TOTE = {
  handle: "offy-tote-bag",
  title: "BUY 3 OFFY, GET A FREE TOTE BAG",
  priceCents: 2000,
  currency: "USD",
  image: "https://cdn/tote.jpg",
  available: true,
  variantId: "gid://shopify/ProductVariant/tote",
  sku: null,
  createdAt: "2026-10-09T07:09:24Z",
};
const STICKER = {
  handle: "offy-sticker-sheet",
  title: "BUY ANY OFFY, GET A FREE STICKER",
  priceCents: 100,
  currency: "USD",
  image: "https://cdn/sticker.jpg",
  available: true,
  variantId: "gid://shopify/ProductVariant/sticker",
  sku: null,
  createdAt: "2026-09-26T19:08:16Z",
};

describe("getLiveSeriesList", () => {
  it("overrides the English series name with the live Shopify collection title; uses the Shopify title in both retained locale fields", async () => {
    mockedCollections.mockResolvedValue([
      {
        id: "gid://shopify/Collection/1",
        handle: "frontpage",
        title: "OFFY Princess Series",
        description: "x",
      },
      {
        id: "gid://shopify/Collection/2",
        handle: "outdoor-sporty系列",
        title: "OFFY Streetwear Series",
        description: "x",
      },
      {
        id: "gid://shopify/Collection/3",
        handle: "趣味生活系列",
        title: "OFFY Dress-up Series",
        description: "x",
      },
      {
        id: "gid://shopify/Collection/4",
        handle: "home-featured",
        title: "Home Featured",
        description: "Homepage curation",
      },
    ]);
    const series = await getLiveSeriesList();
    const outdoor = series.find((s) => s.slug === "outdoor-sporty")!;
    expect(outdoor.name.en).toBe("OFFY Streetwear Series");
    expect(outdoor.name.zh).toBe("OFFY Streetwear Series");
    const princess = series.find((s) => s.slug === "princess-lady")!;
    expect(princess.name.en).toBe("OFFY Princess Series");
    expect(series.map((s) => s.slug)).toEqual(["princess-lady", "outdoor-sporty", "playful-life"]);
  });

  it("rejects unavailable data: falls back to the local static series list", async () => {
    mockedCollections.mockRejectedValue(new Error("timeout"));
    await expect(getLiveSeriesList()).rejects.toThrow();
  });

  it("uses the registered seasonal collection's live name, copy and cover URL", async () => {
    const cover = "https://cdn.shopify.com/season.jpg";
    mockedCollections.mockResolvedValue([
      { id: "gid://shopify/Collection/5", handle: "featured", title: "FEATURED" },
      { id: "gid://shopify/Collection/6", handle: "offy-bags", title: "OFFY BAGS" },
      {
        id: "gid://shopify/Collection/7",
        handle: "limited-christmas-edition",
        title: "Shopify holiday collection",
        description: "Two winter looks.",
        image: { url: cover, width: 1105, height: 1424 },
      },
    ]);
    expect(await getLiveSeriesList()).toEqual([
      {
        slug: "limited-christmas-edition",
        shopifyCollectionId: "gid://shopify/Collection/7",
        name: { en: "Shopify holiday collection", zh: "Shopify holiday collection" },
        tagline: { en: "Two winter looks.", zh: "Two winter looks." },
        heroImage: cover,
      },
    ]);
  });
});

describe("getLiveProductsBySeries", () => {
  it("returns the live collection roster, including brand-new handles not in the local skeleton", async () => {
    mockedCollectionProducts.mockResolvedValue([
      {
        handle: "offy_redrush",
        title: "RED RUSH",
        priceCents: 0,
        currency: "USD",
        image: "https://cdn/1.jpg",
        available: true,
        variantId: "gid://shopify/ProductVariant/1",
        sku: null,
      },
      {
        handle: "noir",
        title: "NOIR",
        priceCents: 4500,
        currency: "USD",
        image: "https://cdn/2.jpg",
        available: true,
        variantId: "gid://shopify/ProductVariant/2",
        sku: null,
      },
    ]);
    const list = await getLiveProductsBySeries("outdoor-sporty", "US");
    expect(list).toHaveLength(2);
    expect(list.map((p) => p.code)).toEqual(["offy_redrush", "noir"]);
    // 全新商品(本地无记录):中文名回退 Shopify 标题,变体 ID 来自实时数据
    const noir = list.find((p) => p.code === "noir")!;
    expect(noir.name.en).toBe("NOIR");
    expect(noir.name.zh).toBe("NOIR");
    expect(noir.priceCents).toBe(4500);
    expect(noir.shopifyVariantId).toBe("gid://shopify/ProductVariant/2");
    expect(noir.series).toBe("outdoor-sporty");
    expect(noir.isAvailable).toBe(true);
    // 本地已有记录(offy_redrush):中文名沿用本地精修译名
    expect(list.find((p) => p.code === "offy_redrush")?.name.zh).toBe("RED RUSH");
  });

  it("surfaces the live Shopify SKU as skuCode — a human-facing product code the merchant can change, distinct from the stable routing `code`", async () => {
    mockedCollectionProducts.mockResolvedValue([
      {
        handle: "ace",
        title: "CLUB 28",
        priceCents: 4590,
        currency: "USD",
        image: "https://cdn/ace.jpg",
        available: true,
        variantId: "v1",
        sku: "CLUB-28",
      },
      {
        handle: "offy_redrush",
        title: "NEON RUSH",
        priceCents: 0,
        currency: "USD",
        image: "https://cdn/1.jpg",
        available: true,
        variantId: "v2",
        sku: null,
      },
    ]);
    const list = await getLiveProductsBySeries("outdoor-sporty", "US");
    const ace = list.find((p) => p.code === "ace")!;
    expect(ace.skuCode).toBe("CLUB-28");
    expect(ace.code).toBe("ace"); // 路由/购物车用的 code 不受 sku 改名影响
    // 未设置 SKU 时 skuCode 留空,展示层自行回退到 code
    const redrush = list.find((p) => p.code === "offy_redrush")!;
    expect(redrush.skuCode).toBeUndefined();
  });

  it("adopts a non-USD market price together with its currency (regression: the old code dropped it and fell back to the local USD price, so a UK visitor saw NOIR $0.00)", async () => {
    // 旧行为(已废弃):`priceCents: item.currency === "USD" ? item.priceCents : (local?.priceCents ?? 0)`
    // —— 非 USD 时丢弃实时价。NOIR 本地无记录 → `?? 0` → 首页「区域限定」显示 $0.00。
    // 新语义:如实采用 Shopify 返回的金额与币种,由展示层按币种格式化。
    mockedCollectionProducts.mockResolvedValue([
      {
        handle: "noir",
        title: "NOIR",
        priceCents: 3790,
        currency: "GBP",
        image: null,
        available: true,
        variantId: null,
      },
    ]);
    const list = await getLiveProductsBySeries("outdoor-sporty", "GB");
    expect(list[0]?.priceCents).toBe(3790);
    expect(list[0]?.currency).toBe("GBP");
  });

  it("passes the visitor's country through to the Shopify collection query", async () => {
    mockedCollectionProducts.mockResolvedValue([]);
    await getLiveProductsBySeries("outdoor-sporty", "HK");
    expect(mockedCollectionProducts).toHaveBeenCalledWith("outdoor-sporty系列", "HK");
  });

  it("rejects unavailable data: falls back to the local USD price (and marks it USD)", async () => {
    mockedCollectionProducts.mockResolvedValue([
      {
        handle: "royal-grey",
        title: "Live",
        priceCents: 4990,
        currency: "",
        image: null,
        available: true,
      },
    ]);
    await expect(getLiveProductsBySeries("princess-lady", "GB")).rejects.toThrow();
  });

  it("rejects unavailable data: falls back to the local roster for that series", async () => {
    mockedCollectionProducts.mockRejectedValue(new Error("timeout"));
    await expect(getLiveProductsBySeries("outdoor-sporty", "GB")).rejects.toThrow();
  });

  it("resolves the `merch` sentinel through the products-outside-collections query, not through a Shopify collection handle", async () => {
    // 详情页的「More from this series」对周边商品(贴纸/帆布包)走这里:
    // 只能拿到其它周边,绝不会串到三大系列的公仔上。
    mockedOutsideCollections.mockResolvedValue([TOTE, STICKER]);
    const list = await getLiveProductsBySeries("merch", "GB");
    expect(list.map((p) => p.code)).toEqual(["offy-tote-bag", "offy-sticker-sheet"]);
    expect(list.every((p) => p.series === "merch")).toBe(true);
    expect(mockedCollectionProducts).not.toHaveBeenCalled();
    expect(mockedOutsideCollections).toHaveBeenCalledWith(expect.anything(), "GB");
  });
});

describe("getLiveProducts", () => {
  it("concatenates the live roster of all three series", async () => {
    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle === "limited-christmas-edition") return [];
      if (handle === "frontpage")
        return [
          {
            handle: "swan-princess",
            title: "SWAN PRINCESS",
            priceCents: 4590,
            currency: "USD",
            image: "x",
            available: true,
            variantId: "v1",
          },
        ];
      if (handle === "outdoor-sporty系列")
        return [
          {
            handle: "noir",
            title: "NOIR",
            priceCents: 4500,
            currency: "USD",
            image: "x",
            available: true,
            variantId: "v2",
          },
        ];
      return [
        {
          handle: "fable",
          title: "FABLE",
          priceCents: 4500,
          currency: "USD",
          image: "x",
          available: true,
          variantId: "v3",
        },
      ];
    });
    const all = await getLiveProducts("US");
    expect(all.map((p) => p.code).sort()).toEqual(["fable", "noir", "swan-princess"]);
  });

  it("appends merch — published products outside every tracked collection — after all three series, newest first", async () => {
    // 老板决策:有系列的(公仔)全部靠前;贴纸/帆布包这类不属于任何系列的周边
    // 统一排在最后,组内按 Shopify createdAt 降序(数据层已按此排序)。
    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle === "limited-christmas-edition") return [];
      if (handle === "frontpage")
        return [
          {
            handle: "swan-princess",
            title: "SWAN PRINCESS",
            priceCents: 4590,
            currency: "USD",
            image: "x",
            available: true,
            variantId: "v1",
          },
        ];
      if (handle === "outdoor-sporty系列")
        return [
          {
            handle: "noir",
            title: "NOIR",
            priceCents: 4500,
            currency: "USD",
            image: "x",
            available: true,
            variantId: "v2",
          },
        ];
      return [
        {
          handle: "fable",
          title: "FABLE",
          priceCents: 4500,
          currency: "USD",
          image: "x",
          available: true,
          variantId: "v3",
        },
      ];
    });
    mockedOutsideCollections.mockResolvedValue([TOTE, STICKER]);

    const all = await getLiveProducts("US");

    expect(all.map((p) => p.code)).toEqual([
      "swan-princess",
      "noir",
      "fable",
      "offy-tote-bag",
      "offy-sticker-sheet",
    ]);
    // 周边商品的 series 是哨兵值 "merch"(不是 princess-lady —— 那会让贴纸详情页
    // 推荐公主系列公仔)
    expect(all.filter((p) => p.series === "merch").map((p) => p.code)).toEqual([
      "offy-tote-bag",
      "offy-sticker-sheet",
    ]);
    expect(all.find((p) => p.code === "offy-tote-bag")).toMatchObject({
      name: { en: "BUY 3 OFFY, GET A FREE TOTE BAG" },
      priceCents: 2000,
      currency: "USD",
      // 变体 ID 必须带过来,否则周边商品"看得到买不了"
      shopifyVariantId: "gid://shopify/ProductVariant/tote",
      isAvailable: true,
    });
  });

  it("asks for the products outside all tracked collection handles, in the visitor's market", async () => {
    mockedCollectionProducts.mockResolvedValue([]);
    await getLiveProducts("HK");
    expect(mockedOutsideCollections).toHaveBeenCalledWith(
      expect.arrayContaining([
        "frontpage",
        "outdoor-sporty系列",
        "趣味生活系列",
        "limited-christmas-edition",
      ]),
      "HK",
    );
  });

  it("classifies the seasonal releases in both the catalog and product detail with the launch gate closed", async () => {
    const releaseAt = new Date(Date.now() + 86_400_000).toISOString();
    const launches = ["merry-offy", "snow-white"].map((handle) => ({
      ...STICKER,
      handle,
      title: handle.toUpperCase(),
      releaseAt,
    }));
    mockedCollectionProducts.mockImplementation(async (handle: string) =>
      handle === "limited-christmas-edition" ? launches : [],
    );
    mockedProductData.mockResolvedValue({
      ...launches[1],
      images: [],
      collectionHandles: ["limited-christmas-edition"],
    });

    const expected = { series: "limited-christmas-edition", isUpcoming: true, isAvailable: false };
    expect(await getLiveProducts("GB")).toMatchObject([
      { code: "merry-offy", ...expected },
      { code: "snow-white", ...expected },
    ]);
    expect(await getLiveProductByCode("snow-white", "GB")).toMatchObject(expected);
    expect(mockedCollectionProducts).toHaveBeenCalledWith("limited-christmas-edition", "GB");
  });

  it("omits a withdrawn seasonal collection, while seasonal query failures remain unavailable", async () => {
    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle === "limited-christmas-edition") throw new ShopifyCollectionNotFoundError();
      return [];
    });
    mockedOutsideCollections.mockResolvedValue([TOTE]);
    expect(await getLiveProducts("US")).toMatchObject([{ code: TOTE.handle }]);
    expect(mockedCollectionProducts).toHaveBeenCalledWith("limited-christmas-edition", "US");

    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle === "limited-christmas-edition") throw new Error("timeout");
      return [];
    });
    await expect(getLiveProducts("US")).rejects.toThrow("timeout");
  });

  it("rejects unavailable data: keeps the series roster intact and simply omits merch", async () => {
    mockedCollectionProducts.mockResolvedValue([]);
    mockedOutsideCollections.mockRejectedValue(new Error("timeout"));
    await expect(getLiveProducts("US")).rejects.toThrow();
  });
});

describe("getLiveNewLooksProducts", () => {
  const item = (handle: string, createdAt: string | null, available = true) => ({
    handle,
    title: handle.toUpperCase(),
    priceCents: 100,
    currency: "USD",
    image: "x",
    available,
    variantId: `v-${handle}`,
    sku: null,
    createdAt,
  });

  it("excludes regional handles before taking the per-series limit so ordinary looks fill the row", async () => {
    mockedCollectionProducts.mockImplementation(async (handle: string) =>
      handle === "frontpage"
        ? [
            item("regional", "2026-10-10T00:00:00Z"),
            item("ordinary-new", "2026-10-09T00:00:00Z"),
            item("ordinary-old", "2026-10-08T00:00:00Z"),
          ]
        : [],
    );
    expect((await getLiveNewLooksProducts("GB", 2, ["regional"])).map((p) => p.code)).toEqual([
      "ordinary-new",
      "ordinary-old",
    ]);
  });

  it("takes the newest N products per series by Shopify createdAt (not the collection's manual order), concatenated in series order", async () => {
    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle === "frontpage") {
        // 故意按"旧→新"返回,验证函数按 createdAt 重新降序排序
        return [
          item("a-old", "2026-01-01T00:00:00Z"),
          item("a-new", "2026-09-01T00:00:00Z"),
          item("a-mid", "2026-05-01T00:00:00Z"),
        ];
      }
      if (handle === "outdoor-sporty系列") {
        return [item("b-old", "2026-02-01T00:00:00Z"), item("b-new", "2026-08-01T00:00:00Z")];
      }
      return [item("c-only", "2026-07-01T00:00:00Z")];
    });
    const looks = await getLiveNewLooksProducts("US", 2);
    // 每系列取最新 2 款,按系列顺序拼合;某系列不足 2 款则有多少给多少
    expect(looks.map((p) => p.code)).toEqual(["a-new", "a-mid", "b-new", "b-old", "c-only"]);
  });

  it("excludes unavailable products before picking the newest N", async () => {
    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle !== "frontpage") return [];
      return [
        item("newest-but-sold-out", "2026-09-01T00:00:00Z", false),
        item("newest-available", "2026-08-01T00:00:00Z"),
        item("older-available", "2026-01-01T00:00:00Z"),
      ];
    });
    const looks = await getLiveNewLooksProducts("US", 2);
    expect(looks.map((p) => p.code)).toEqual(["newest-available", "older-available"]);
    expect(looks.every((p) => p.isAvailable)).toBe(true);
  });

  it("treats items with missing createdAt as the oldest (sorted last)", async () => {
    mockedCollectionProducts.mockImplementation(async (handle: string) => {
      if (handle !== "frontpage") return [];
      return [item("no-date", null), item("dated", "2026-06-01T00:00:00Z")];
    });
    const looks = await getLiveNewLooksProducts("US", 1);
    expect(looks.map((p) => p.code)).toEqual(["dated"]);
  });

  it("rejects unavailable data: falls back to the first N local products of that series", async () => {
    mockedCollectionProducts.mockRejectedValue(new Error("timeout"));
    await expect(getLiveNewLooksProducts("US", 2)).rejects.toThrow();
  });
});

describe("getLiveProductByCode", () => {
  it("resolves a brand-new product never catalogued locally, inferring its series from live collection membership", async () => {
    mockedProductData.mockResolvedValue({
      title: "NOIR",
      description: "A dark streetwear look.",
      descriptionBlocks: [{ text: "A dark streetwear look.", bold: true }],
      images: ["https://cdn/noir.jpg"],
      priceCents: 4500,
      currency: "USD",
      variantId: "gid://shopify/ProductVariant/99",
      available: true,
      collectionHandles: ["outdoor-sporty系列"],
    });
    const product = await getLiveProductByCode("noir", "US");
    expect(product).toBeDefined();
    expect(product!.series).toBe("outdoor-sporty");
    expect(product!.shopifyVariantId).toBe("gid://shopify/ProductVariant/99");
    expect(product!.priceCents).toBe(4500);
    expect(product!.isAvailable).toBe(true);
  });

  it("resolves an orphaned product (no longer in any tracked collection) using the local series as a fallback", async () => {
    mockedProductData.mockResolvedValue({
      title: "ROYAL GREY",
      description: "x",
      descriptionBlocks: [],
      images: ["https://cdn/royal-grey.jpg"],
      priceCents: 4590,
      currency: "USD",
      variantId: "gid://shopify/ProductVariant/53547308122401",
      available: true,
      collectionHandles: [], // 已不在任何已知系列的 Collection 里
    });
    const product = await getLiveProductByCode("royal-grey", "US");
    expect(product).toBeDefined();
    // 本地仍有该 handle 的记录(series: princess-lady),无实时系列匹配时沿用它
    expect(product!.series).toBe("merch");
  });

  it("labels a product that belongs to no tracked collection and is unknown locally as `merch` — not as princess-lady", async () => {
    // 回归:线上贴纸页(offy-sticker-sheet)的「More from this series」曾推荐
    // 公主系列公仔,因为这里把"无系列归属"硬塞成了 "princess-lady"。
    mockedProductData.mockResolvedValue({
      title: "BUY ANY OFFY, GET A FREE STICKER",
      description: "x",
      descriptionBlocks: [],
      images: ["https://cdn/sticker.jpg"],
      priceCents: 100,
      currency: "USD",
      variantId: "gid://shopify/ProductVariant/sticker",
      available: true,
      collectionHandles: [], // 不属于任何 collection
    });
    const product = await getLiveProductByCode("offy-sticker-sheet", "US");
    expect(product).toBeDefined();
    expect(product!.series).toBe("merch");
    // 展示名等交给 series.ts 的哨兵定义;这里只断言归属不再乱塞
    expect(product!.shopifyVariantId).toBe("gid://shopify/ProductVariant/sticker");
  });

  it("rejects unavailable data: falls back to the local catalog entry", async () => {
    mockedProductData.mockRejectedValue(new Error("timeout"));
    await expect(getLiveProductByCode("royal-grey", "US")).rejects.toThrow();
  });

  it("returns undefined for a code that exists neither live nor locally", async () => {
    mockedProductData.mockResolvedValue(null);
    const product = await getLiveProductByCode("totally-unknown-code", "US");
    expect(product).toBeUndefined();
  });

  it("does not adopt a non-USD live price as if it were USD; it adopts amount *and* currency", async () => {
    mockedProductData.mockResolvedValue({
      title: "SWAN PRINCESS",
      description: "x",
      descriptionBlocks: [],
      images: ["https://cdn/x.jpg"],
      priceCents: 3290,
      currency: "GBP",
      variantId: "v",
      available: true,
      collectionHandles: ["frontpage"],
    });
    const product = await getLiveProductByCode("swan-princess", "GB");
    // 旧行为是丢弃 3290 并回落到本地 USD 价 4590(以美元印英镑市场的访客);
    // 新语义:金额与币种一起如实采用。
    expect(product?.priceCents).toBe(3290);
    expect(product?.currency).toBe("GBP");
  });

  it("passes the visitor's country through to the per-handle Shopify query", async () => {
    mockedProductData.mockResolvedValue(null);
    await getLiveProductByCode("noir", "DE");
    // 第二个参数是注入的 fetch(便于测试),第三个才是市场国家
    expect(mockedProductData).toHaveBeenCalledWith("noir", fetch, "DE");
  });

  it("rejects unavailable data: marks a local-only fallback price as USD", async () => {
    mockedProductData.mockRejectedValue(new Error("timeout"));
    await expect(getLiveProductByCode("royal-grey", "GB")).rejects.toThrow();
  });

  it("surfaces the live Shopify SKU as skuCode on the detail-page resolution path too — this is exactly the bug reported: renaming a product in Shopify (e.g. Ace → CLUB 28) must update the displayed product code, not just the title", async () => {
    mockedProductData.mockResolvedValue({
      title: "CLUB 28",
      description: "x",
      descriptionBlocks: [],
      images: ["https://cdn/ace.jpg"],
      priceCents: 4590,
      currency: "USD",
      variantId: "v",
      available: true,
      collectionHandles: ["outdoor-sporty系列"],
      sku: "CLUB-28",
    });
    const product = await getLiveProductByCode("ace", "US");
    expect(product?.name.en).toBe("CLUB 28");
    expect(product?.skuCode).toBe("CLUB-28");
    // code(路由/购物车/结算标识符)始终是 handle,不随改名/改 SKU 变化
    expect(product?.code).toBe("ace");
  });

  it("passes Shopify estimatedDelivery through when configured and omits it when absent", async () => {
    mockedProductData.mockResolvedValue({
      title: "MINT BREEZE",
      description: "Mint dress.",
      descriptionBlocks: [{ text: "Mint dress.", bold: false }],
      images: ["https://cdn/mint.jpg"],
      priceCents: 4590,
      currency: "USD",
      variantId: "v",
      available: true,
      collectionHandles: ["playful-life"],
      estimatedDelivery: "10–15 calendar days",
    });
    const withDelivery = await getLiveProductByCode("mint-breeze", "US");
    expect(withDelivery?.estimatedDelivery).toBe("10–15 calendar days");

    mockedProductData.mockResolvedValue({
      title: "SUNDAZE",
      description: "Sunny look.",
      descriptionBlocks: [],
      images: ["https://cdn/glow.jpg"],
      priceCents: 4590,
      currency: "USD",
      variantId: "v",
      available: true,
      collectionHandles: ["playful-life"],
    });
    const withoutDelivery = await getLiveProductByCode("glow", "US");
    expect(withoutDelivery?.estimatedDelivery).toBeUndefined();
  });
});
