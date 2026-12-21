// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("../../catalog/live", async () => ({
  getLiveProductByCode: vi.fn((await import("../../../test/product")).testProductLookup),
}));

import { getLiveProductByCode } from "../../catalog/live";
import { cartMutation } from "./client";
import { ShopifyPaymentProvider } from "./provider";
import type { Product } from "../../../lib/catalog";

const MOTARO_VARIANT = "gid://shopify/ProductVariant/53491815579937";
const mockedProduct = getLiveProductByCode as unknown as ReturnType<typeof vi.fn>;

/** 一个"存在且有变体、但已售罄"的商品。 */
const soldOut = (code: string, variantId: string): Product => ({
  code,
  slug: code,
  series: "princess-lady",
  name: { zh: code, en: code },
  description: { zh: "", en: "" },
  priceCents: 4500,
  currency: "USD",
  dimensions: null,
  images: ["https://cdn/x.jpg"],
  emotionTags: { zh: [], en: [] },
  featured: false,
  isAvailable: false,
  isUpcoming: false,
  isQuoteOnly: false,
  sortOrder: 0,
  shopifyVariantId: variantId,
});

it.each(["cart", "buy-now"] as const)(
  "rejects a held product before creating a Shopify cart from %s",
  async (intent) => {
    const code = "fable";
    const product: Product = {
      ...soldOut(code, MOTARO_VARIANT),
      isAvailable: true,
      purchaseStatus: { kind: "on-hold" },
    };
    const createCart = vi.fn();
    const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });
    await mockedProduct.withImplementation(
      async () => product,
      async () => {
        expect(
          await provider.createCheckout({ items: [{ code, quantity: 1 }], locale: "en", intent }),
        ).toMatchObject({
          ok: false,
          status: 400,
          error: "product_on_hold",
          items: [{ code, reason: "product_on_hold" }],
        });
      },
    );
    expect(createCart).not.toHaveBeenCalled();
  },
);

it("preserves Shopify checkout for a purchasable restocking item", async () => {
  const code = "nova";
  const product: Product = {
    ...soldOut(code, MOTARO_VARIANT),
    isAvailable: true,
    purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" },
  };
  const createCart = vi.fn(async () => ({
    id: "gid://shopify/Cart/test",
    checkoutUrl: "https://shop.example.com/cart/test",
  }));
  const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });
  await mockedProduct.withImplementation(
    async () => product,
    async () => {
      expect(
        await provider.createCheckout({ items: [{ code, quantity: 2 }], locale: "en" }),
      ).toMatchObject({ ok: true });
    },
  );
  expect(createCart).toHaveBeenCalledWith([{ merchandiseId: MOTARO_VARIANT, quantity: 2 }]);
});

describe("illustrated tote gift checkout", () => {
  const toteCode = "offy-illustrated-tote-bag";
  const first = "gid://shopify/ProductVariant/501";
  const chosen = "gid://shopify/ProductVariant/502";
  const qualifyingCollection = "gid://shopify/Collection/791";
  const reward = { code: toteCode, variantId: chosen, quantity: 1 };
  const buy = { code: "mint-breeze", quantity: 3 };
  const rule = {
    id: "gid://shopify/DiscountAutomaticNode/1698716287265",
    minimum: 3,
    usesPerOrderLimit: 1,
    qualifying: [qualifyingCollection],
    rewards: [first, chosen],
  };
  const tote: Product = {
    ...soldOut(toteCode, first),
    isAvailable: true,
    priceCents: 0,
    shopifyProductId: "gid://shopify/Product/712",
    toteGift: {
      optionName: "Style",
      styles: [first, chosen].map((id) => ({
        id,
        name: id,
        available: true,
        image: null,
        priceCents: 0,
        currency: "USD",
      })),
    },
  };
  const doll = {
    ...soldOut(buy.code, MOTARO_VARIANT),
    isAvailable: true,
    shopifyCollectionIds: [qualifyingCollection],
  };

  async function submit(
    items: Array<{ code: string; quantity: number; variantId?: string }>,
    activeRule: typeof rule | undefined = rule,
    droppedId?: string,
    giftTotal = "0.00",
  ) {
    const createCart = vi.fn(async (lines: { merchandiseId: string; quantity: number }[]) => ({
      id: "gid://shopify/Cart/test",
      checkoutUrl: "https://example.com/checkout",
      lines: {
        nodes: lines
          .filter(({ merchandiseId }) => merchandiseId !== droppedId)
          .map(({ merchandiseId, quantity }) => ({
            merchandise: { id: merchandiseId },
            quantity,
            cost: {
              totalAmount: {
                amount: merchandiseId === chosen ? giftTotal : "149.70",
                currencyCode: "USD",
              },
            },
          })),
        pageInfo: { hasNextPage: false },
      },
    }));
    const provider = new ShopifyPaymentProvider({
      createCart,
      configured: () => true,
      readOrderGiftRules: async () => (activeRule ? [activeRule] : []),
    });
    let result: Awaited<ReturnType<ShopifyPaymentProvider["createCheckout"]>> | undefined;
    await mockedProduct.withImplementation(
      async (code: string) =>
        code === toteCode
          ? tote
          : code === buy.code
            ? doll
            : { ...doll, code, shopifyCollectionIds: [] },
      async () => {
        result = await provider.createCheckout({ items, locale: "en", country: "US" });
      },
    );
    return { result, createCart };
  }

  it("blocks a tote charge and identifies the optional gift for recovery", async () => {
    const { result } = await submit([buy, reward], rule, undefined, "20.00");
    expect(result).toMatchObject({
      ok: false,
      error: "gift_not_free",
      items: [{ code: toteCode, reason: "gift_not_free" }],
    });
  });

  it("passes the selected style rather than the first variant", async () => {
    const { result, createCart } = await submit([buy, reward]);
    expect(result).toMatchObject({ ok: true });
    expect(createCart).toHaveBeenCalledWith([
      { merchandiseId: MOTARO_VARIANT, quantity: 3 },
      { merchandiseId: chosen, quantity: 1 },
    ]);
  });

  it.each([
    { items: [reward], error: "gift_not_qualified" },
    {
      items: [{ ...buy, quantity: 2 }, { code: "unqualified", quantity: 5 }, reward],
      error: "gift_not_qualified",
    },
    { items: [buy, { code: toteCode, quantity: 1 }], error: "gift_style_required" },
    { items: [buy, { ...reward, variantId: MOTARO_VARIANT }], error: "gift_style_required" },
    { items: [buy, reward, { ...reward, variantId: first }], error: "purchase_limit_exceeded" },
  ])("refuses a gift before cart creation: $error", async ({ items, error }) => {
    const { result, createCart } = await submit(items);
    expect(result).toMatchObject({ ok: false, error });
    expect(createCart).not.toHaveBeenCalled();
  });

  it("rejects a style removed from the live offer and a rule with a mismatched cap", async () => {
    const removed = await submit([buy, reward], { ...rule, rewards: [first] });
    expect(removed.result).toMatchObject({ ok: false, error: "unavailable_items" });
    const cap = await submit([buy, reward], { ...rule, usesPerOrderLimit: 2 });
    expect(cap.result).toMatchObject({ ok: false, status: 503, error: "gift_rules_unavailable" });
    expect(removed.createCart).not.toHaveBeenCalled();
    expect(cap.createCart).not.toHaveBeenCalled();
  });

  it.each([chosen, MOTARO_VARIANT])(
    "withholds checkout if Shopify drops a submitted gift or qualifying variant %s",
    async (id) => {
      const { result } = await submit([buy, reward], rule, id);
      expect(result).toMatchObject({ ok: false, status: 502, error: "shopify_error" });
    },
  );
});

describe("SWAN QUEEN reward checkout", () => {
  const swanCode = "swan-princess";
  const swanVariant = "gid://shopify/ProductVariant/53547334598945";
  const eligibleProductId = "gid://shopify/Product/701";
  const paid = { code: "offy_redrush", quantity: 6 };
  const reward = { code: swanCode, quantity: 1 };
  const rule = {
    id: "gid://shopify/DiscountAutomaticNode/1699172253985",
    minimum: 6,
    usesPerOrderLimit: 1,
    qualifying: [eligibleProductId],
    rewards: [swanVariant],
  };

  async function checkout(
    items: { code: string; quantity: number; variantId?: string }[],
    {
      activeRule = rule,
      rewardTotal = "0.00",
      cartCurrency = "USD",
    }: {
      activeRule?: typeof rule | null;
      rewardTotal?: string;
      cartCurrency?: string;
    } = {},
  ) {
    const createCart = vi.fn(async (lines: { merchandiseId: string; quantity: number }[]) => ({
      id: "gid://shopify/Cart/test",
      checkoutUrl: "https://example.com/checkout",
      cost: { totalAmount: { currencyCode: cartCurrency } },
      lines: {
        nodes: lines.map(({ merchandiseId, quantity }) => ({
          merchandise: { id: merchandiseId },
          quantity,
          cost: {
            totalAmount: {
              amount: merchandiseId === swanVariant ? rewardTotal : "275.40",
              currencyCode: "USD",
            },
          },
        })),
        pageInfo: { hasNextPage: false },
      },
    }));
    const provider = new ShopifyPaymentProvider({
      configured: () => true,
      createCart,
      readOrderGiftRules: async () => (activeRule ? [activeRule] : []),
    });
    let result: Awaited<ReturnType<ShopifyPaymentProvider["createCheckout"]>> | undefined;
    await mockedProduct.withImplementation(
      async (code) =>
        code === swanCode || code === "old-swan-handle"
          ? { ...soldOut(swanCode, swanVariant), isAvailable: true, priceCents: 9900 }
          : {
              ...soldOut(code, MOTARO_VARIANT),
              isAvailable: true,
              shopifyProductId: eligibleProductId,
              priceCents: code === "free-add-on" ? 0 : 4590,
            },
      async () => {
        result = await provider.createCheckout({ items, locale: "en", country: "US" });
      },
    );
    return { result, createCart };
  }

  it.each([
    [[{ code: "old-swan-handle", quantity: 1 }], "gift_not_qualified"],
    [
      [{ ...paid, quantity: 5 }, { code: "free-add-on", quantity: 1 }, reward],
      "gift_not_qualified",
    ],
    [[paid, reward, reward], "purchase_limit_exceeded"],
  ] as const)("blocks an ineligible bag before Shopify cart creation", async (items, reason) => {
    const { result, createCart } = await checkout([...items]);
    expect(result).toMatchObject({ ok: false, error: reason });
    expect(createCart).not.toHaveBeenCalled();
  });

  it("uses the active Shopify minimum and fails closed when the rule is unavailable", async () => {
    const higher = await checkout([paid, reward], { activeRule: { ...rule, minimum: 7 } });
    expect(higher.result).toMatchObject({ ok: false, error: "gift_not_qualified" });
    expect(higher.createCart).not.toHaveBeenCalled();
    const inactive = await checkout([paid, reward], { activeRule: null });
    expect(inactive.result).toMatchObject({ ok: false, error: "gift_rules_unavailable" });
    expect(inactive.createCart).not.toHaveBeenCalled();
  });

  it("still rejects a charged gift when the cart currency also conflicts", async () => {
    const charged = await checkout([paid, reward], { rewardTotal: "99.00", cartCurrency: "GBP" });
    expect(charged.result).toMatchObject({ ok: false, error: "gift_not_free" });
  });

  it("opens checkout for one verified SWAN QUEEN only when Shopify returns a free line", async () => {
    const free = await checkout([paid, reward]);
    expect(free.result).toMatchObject({ ok: true });
    expect(free.createCart).toHaveBeenCalledWith([
      { merchandiseId: MOTARO_VARIANT, quantity: 6 },
      { merchandiseId: swanVariant, quantity: 1 },
    ]);
    const charged = await checkout([paid, reward], { rewardTotal: "99.00" });
    expect(charged.result).toMatchObject({ ok: false, error: "gift_not_free" });
  });
});

describe("cartMutation (checkout market)", () => {
  it("prices the cart in the visitor's market — country goes into both @inContext and buyerIdentity", () => {
    // 修复前这里固定注入 SHOPIFY_MARKET_COUNTRY(=US):英国访客在站上看到
    // £37.90,点结算却被送到按 USD 计价的结账页。buyerIdentity.countryCode
    // 是 Shopify Markets 决定 presentment 币种的依据,必须跟着访客走。
    const gb = cartMutation("GB", "en");
    expect(gb).toContain("@inContext(country: GB, language: EN)");
    expect(gb).toContain("buyerIdentity: { countryCode: GB }");
  });

  it("keeps the zh storefront's checkout language", () => {
    expect(cartMutation("HK", "zh")).toContain("@inContext(country: HK, language: ZH_CN)");
  });

  it("carries the post-checkout return signal as a cart attribute (CartInput has no returnUrl)", () => {
    // 已用本店 Storefront 探针确认 `attributes: [AttributeInput!]` 在 schema 上存在;
    // 若这里漏掉,`/checkout/return` 就永远收不到回站信号,袋子也就清不掉。
    const m = cartMutation("US", "en");
    expect(m).toContain("$attributes: [AttributeInput!]");
    expect(m).toContain("attributes: $attributes");
  });
});

describe("ShopifyPaymentProvider.createCheckout", () => {
  const limited = {
    ...soldOut("merry-offy", "gid://shopify/ProductVariant/1"),
    isAvailable: true,
    shopifyProductId: "gid://shopify/Product/10801732452641",
    maxQuantityPerOrder: 1 as const,
  };

  it.each([
    { items: [{ code: "merry-offy", quantity: 2 }], codes: ["merry-offy"] },
    {
      items: [
        { code: "merry-offy", quantity: 1 },
        { code: "merry-offy", quantity: 1 },
      ],
      codes: ["merry-offy"],
    },
    {
      items: [
        { code: "merry-offy", quantity: 1 },
        { code: "merry-offy-alternate", quantity: 1 },
      ],
      codes: ["merry-offy", "merry-offy-alternate"],
    },
  ])(
    "blocks a combined product quantity above one before creating a cart: $items",
    async ({ items, codes }) => {
      for (const item of items) {
        mockedProduct.mockResolvedValueOnce({
          ...limited,
          shopifyVariantId:
            item.code === limited.code
              ? limited.shopifyVariantId
              : "gid://shopify/ProductVariant/2",
        });
      }
      const createCart = vi.fn();
      const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });

      await expect(provider.createCheckout({ items, locale: "en" })).resolves.toEqual({
        ok: false,
        status: 400,
        error: "purchase_limit_exceeded",
        items: codes.map((code) => ({ code, reason: "purchase_limit_exceeded" })),
      });
      expect(createCart).not.toHaveBeenCalled();
    },
  );

  it("passes one limited unit and the original quantity of ordinary items to checkout", async () => {
    mockedProduct.mockResolvedValueOnce(limited);
    const createCart = vi.fn().mockResolvedValue({ checkoutUrl: "https://example.com/checkout" });
    const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });

    await expect(
      provider.createCheckout({
        items: [
          { code: "merry-offy", quantity: 1 },
          { code: "offy_redrush", quantity: 2 },
        ],
        locale: "en",
      }),
    ).resolves.toMatchObject({ ok: true });
    expect(createCart).toHaveBeenCalledWith([
      { merchandiseId: limited.shopifyVariantId, quantity: 1 },
      { merchandiseId: MOTARO_VARIANT, quantity: 2 },
    ]);
  });

  it("creates a Shopify cart and returns the checkoutUrl as a redirect", async () => {
    const createCart = vi.fn().mockResolvedValue({
      id: "gid://shopify/Cart/abc",
      checkoutUrl: "https://ujc6x6-41.myshopify.com/cart/c/abc?key=k",
    });
    const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });

    // offy_redrush is mapped to the MOTARO variant in the catalog.
    const result = await provider.createCheckout({
      items: [{ code: "offy_redrush", quantity: 2 }],
      locale: "en",
    });

    expect(result).toEqual({
      ok: true,
      provider: "shopify",
      redirect: { kind: "redirect", url: "https://ujc6x6-41.myshopify.com/cart/c/abc?key=k" },
    });
    expect(createCart).toHaveBeenCalledWith([{ merchandiseId: MOTARO_VARIANT, quantity: 2 }]);
  });

  it("returns 400 unknown_items (naming the item) for an unknown product", async () => {
    const provider = new ShopifyPaymentProvider({ createCart: vi.fn(), configured: () => true });
    const result = await provider.createCheckout({
      items: [{ code: "NOPE", quantity: 1 }],
      locale: "en",
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      error: "unknown_items",
      items: [{ code: "NOPE", reason: "unknown_items" }],
    });
  });

  it("returns 400 unknown_items when a product has no Shopify variant mapping", async () => {
    // PCOF1-A3 has no shopifyVariantId.
    const createCart = vi.fn();
    const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });
    const result = await provider.createCheckout({
      items: [{ code: "PCOF1-A3", quantity: 1 }],
      locale: "en",
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      error: "unknown_items",
      items: [{ code: "PCOF1-A3", reason: "unknown_items" }],
    });
    expect(createCart).not.toHaveBeenCalled();
  });

  it("classifies a sold-out product as unavailable_items and still names it (P0-3)", async () => {
    // 这正是"顾客一路点到结算才被 400 拦下"的那一类。修复前它和"商品不存在"
    // 共用 invalid_items,界面上只剩一个裸错误码、也不指名是哪一件。
    mockedProduct.mockResolvedValueOnce(soldOut("glimmer", "gid://shopify/ProductVariant/777"));
    const createCart = vi.fn();
    const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });
    const result = await provider.createCheckout({
      items: [{ code: "glimmer", quantity: 1 }],
      locale: "en",
    });
    expect(result).toEqual({
      ok: false,
      status: 400,
      error: "unavailable_items",
      items: [{ code: "glimmer", reason: "unavailable_items" }],
    });
    expect(createCart).not.toHaveBeenCalled();
  });

  it("names every offender when the bag mixes an unavailable item with an unknown one", async () => {
    mockedProduct.mockResolvedValueOnce(soldOut("glimmer", "gid://shopify/ProductVariant/777"));
    const provider = new ShopifyPaymentProvider({ createCart: vi.fn(), configured: () => true });
    const result = await provider.createCheckout({
      items: [
        { code: "glimmer", quantity: 1 },
        // PCOF1-A3 在本地目录里没有 Shopify 变体映射 → unknown_items
        { code: "PCOF1-A3", quantity: 1 },
      ],
      locale: "en",
    });
    expect(result).toMatchObject({
      ok: false,
      status: 400,
      // 有"存在但买不了"的商品时以它为主因,两类都列在 items 里
      error: "unavailable_items",
      items: [
        { code: "glimmer", reason: "unavailable_items" },
        { code: "PCOF1-A3", reason: "unknown_items" },
      ],
    });
  });

  it("returns 503 when Shopify is not configured", async () => {
    const provider = new ShopifyPaymentProvider({ createCart: vi.fn(), configured: () => false });
    const result = await provider.createCheckout({
      items: [{ code: "offy_redrush", quantity: 1 }],
      locale: "en",
    });
    expect(result).toEqual({ ok: false, status: 503, error: "shopify_unavailable" });
  });

  it("returns 502 shopify_error when the Storefront API call fails", async () => {
    const createCart = vi.fn().mockRejectedValue(new Error("boom"));
    const provider = new ShopifyPaymentProvider({ createCart, configured: () => true });
    const result = await provider.createCheckout({
      items: [{ code: "offy_redrush", quantity: 1 }],
      locale: "en",
    });
    expect(result).toEqual({ ok: false, status: 502, error: "shopify_error" });
  });
});

describe("ShopifyPaymentProvider.capture / parseCallback", () => {
  it("capture is a no-op (order owned by Shopify)", async () => {
    const provider = new ShopifyPaymentProvider({ configured: () => true });
    const result = await provider.capture();
    expect(result).toEqual({ ok: false, status: 409, error: "not_supported" });
  });

  it("parseCallback returns null", async () => {
    const provider = new ShopifyPaymentProvider({ configured: () => true });
    const result = await provider.parseCallback();
    expect(result).toBeNull();
  });
});
