import { collabsMode } from "../../collabs/mode";
import { env, isShopifyConfigured, kolEnabled } from "../../../lib/env";
import { publicPath } from "../../../i18n/routing";
import { getLiveProductByCode } from "../../catalog/live";
import type {
  CaptureResult,
  CheckoutItemFailure,
  CompletedPayment,
  CreateCheckoutInput,
  CreateCheckoutResult,
  PaymentProvider,
} from "../types";
import { getKolDb } from "../../kol/database";
import { createIntent, bindCart } from "../../kol/core";
import { setRuntime } from "../../kol/sync";
import { cartCreate, type CartLineInput, type ShopifyCart } from "./client";
import { merchantCurrency } from "@/lib/merchant-market";
import { observeCheckout } from "@/lib/checkout-diagnostics";
import { shopifyCheckoutReturnUrl } from "@/lib/checkout-intent";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { isOrderGiftCode, type OrderGiftCode } from "@/lib/order-gifts";
import type { Product } from "@/lib/catalog/types";
import { readOrderGiftRules, orderGiftEligibility } from "../../shopify/order-gifts";

/** CountryCode 是 GraphQL 枚举，必须作为字面量注入（用变量传不生效）。仅允许两位字母。 */
function marketCountry(): string {
  const c = env.SHOPIFY_MARKET_COUNTRY;
  return /^[A-Z]{2}$/.test(c) ? c : "US";
}

type CreateCartFn = (lines: CartLineInput[]) => Promise<ShopifyCart>;

function lineQuantities(lines: CartLineInput[]) {
  const quantities = new Map<string, number>();
  for (const { merchandiseId, quantity } of lines)
    quantities.set(merchandiseId, (quantities.get(merchandiseId) ?? 0) + quantity);
  return quantities;
}

export interface ShopifyProviderDeps {
  /** Injectable for tests; defaults to the real Storefront cartCreate. */
  createCart?: CreateCartFn;
  /** Injectable for tests; defaults to env-based detection. */
  configured?: () => boolean;
  readOrderGiftRules?: typeof readOrderGiftRules;
}

export class ShopifyPaymentProvider implements PaymentProvider {
  readonly name = "shopify" as const;

  constructor(private deps: ShopifyProviderDeps = {}) {}

  isConfigured(): boolean {
    return (this.deps.configured ?? isShopifyConfigured)();
  }

  async createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult> {
    // 价格与结账都按**访客所在国家**的市场上下文解析:商品价来自
    // `@inContext(country: 访客国家)`,购物车也用同一个国家建,否则站上显示的
    // £37.90 会在结账页变成 $49.90。
    const country = input.country;
    const lines: CartLineInput[] = [];
    const failures: CheckoutItemFailure[] = [];
    const resolved: unknown[] = [];
    const purchases: { product: Product; quantity: number }[] = [];
    const selectedGifts = new Map<
      OrderGiftCode,
      { product: Product; variantId: string; requestCode: string }
    >();
    const totals = new Map<string, { quantity: number; codes: Set<string>; limit?: 1 }>();
    try {
      for (const item of input.items) {
        const product = await getLiveProductByCode(item.code, country ?? marketCountry());
        const code = product?.code ?? item.code;
        const giftCode = isOrderGiftCode(code) ? code : undefined;
        const isToteGift = giftCode === TOTE_GIFT_CODE;
        const style = isToteGift
          ? product?.toteGift?.styles.find(({ id }) => id === item.variantId)
          : undefined;
        const variantId = isToteGift ? style?.id : product?.shopifyVariantId;
        const available = isToteGift
          ? Boolean(style?.available && !product?.isUpcoming)
          : product?.isAvailable;
        resolved.push({
          code: item.code,
          quantity: item.quantity,
          product: product
            ? {
                name: product.name,
                variantId,
                available,
                quoteOnly: product.isQuoteOnly,
                maxQuantityPerOrder: product.maxQuantityPerOrder,
                unitPriceCents: style?.priceCents ?? product.priceCents,
                currency: style?.currency ?? product.currency,
              }
            : null,
        });
        if (product?.purchaseStatus?.kind === "on-hold") {
          failures.push({ code: item.code, reason: "product_on_hold" });
          continue;
        }
        // 售罄/下架/仅有报价的商品此前只是在整单里被"顺带"拒掉,顾客拿到的是一个
        // 没有主语的 400(方案 P0-3:一路点到结算才被 400 拦下)。这里把原因分成
        // 两类并**逐件指名**,让购物袋能说清"哪一件买不了、先移除再试"。
        if (
          !product ||
          !variantId ||
          (item.variantId !== undefined && item.variantId !== variantId)
        ) {
          failures.push({
            code: item.code,
            reason: product && isToteGift ? "gift_style_required" : "unknown_items",
          });
          continue;
        }
        if (!available || product.isQuoteOnly) {
          failures.push({ code: item.code, reason: "unavailable_items" });
          continue;
        }
        const productId = giftCode ?? product.shopifyProductId ?? variantId;
        const total = totals.get(productId) ?? { quantity: 0, codes: new Set<string>() };
        total.quantity += item.quantity;
        total.codes.add(item.code);
        total.limit ??= giftCode ? 1 : product.maxQuantityPerOrder;
        totals.set(productId, total);
        if (giftCode) selectedGifts.set(giftCode, { product, variantId, requestCode: item.code });
        else purchases.push({ product, quantity: item.quantity });
        lines.push({ merchandiseId: variantId, quantity: item.quantity });
      }
    } catch {
      observeCheckout(input.diagnostics, {
        type: "catalog_checked",
        data: {
          country: country ?? marketCountry(),
          resolved,
          failures,
          error: "catalog_unavailable",
        },
      });
      return { ok: false, status: 503, error: "catalog_unavailable" };
    }
    for (const { quantity, codes, limit } of totals.values()) {
      if (limit !== undefined && quantity > limit) {
        for (const code of codes) failures.push({ code, reason: "purchase_limit_exceeded" });
      }
    }
    observeCheckout(input.diagnostics, {
      type: "catalog_checked",
      data: { country: country ?? marketCountry(), resolved, failures },
    });
    if (failures.length > 0) {
      return {
        ok: false,
        status: 400,
        error:
          failures.find((f) => f.reason === "product_on_hold")?.reason ??
          failures.find((f) => f.reason === "unavailable_items")?.reason ??
          failures.find((f) => f.reason === "purchase_limit_exceeded")?.reason ??
          failures.find((f) => f.reason === "gift_style_required")?.reason ??
          "unknown_items",
        items: failures,
      };
    }
    if (lines.length === 0) return { ok: false, status: 400, error: "unknown_items", items: [] };

    if (selectedGifts.size) {
      try {
        const rules = await (this.deps.readOrderGiftRules ?? readOrderGiftRules)([
          ...selectedGifts.keys(),
        ]);
        for (const { product, variantId, requestCode } of selectedGifts.values()) {
          const eligibility = orderGiftEligibility(product, purchases, rules);
          if (!eligibility) return { ok: false, status: 503, error: "gift_rules_unavailable" };
          const error = !eligibility.availableVariantIds.includes(variantId)
            ? "unavailable_items"
            : eligibility.qualifyingQuantity < eligibility.minimum
              ? "gift_not_qualified"
              : null;
          if (error)
            return {
              ok: false,
              status: 400,
              error,
              items: [{ code: requestCode, reason: error, minimum: eligibility.minimum }],
            };
        }
      } catch {
        return { ok: false, status: 503, error: "gift_rules_unavailable" };
      }
    }

    if (!this.isConfigured()) return { ok: false, status: 503, error: "shopify_unavailable" };

    // 回站信号:Shopify 托管结算页不会自动把我们带回来,所以把回跳地址作为
    // **cart attribute** 一起建进购物车(Storefront 的 CartInput 没有 returnUrl
    // 字段,attributes 是官方支持的载体),商家/后台据此配置订单完成后的回跳。
    // 普通购物袋回站沿用清袋，buy-now 回站保留原袋；attribute 不会自动触发回站。
    const returnUrl = shopifyCheckoutReturnUrl(
      env.SITE_URL,
      publicPath(input.locale, "/checkout/return"),
      input.intent,
    );
    let intent: ReturnType<typeof createIntent> = null;
    if (kolEnabled() && !collabsMode() && input.referralTicket) {
      try {
        intent = createIntent(getKolDb(), input.referralTicket, env.KOL_SIGNING_SECRET!);
      } catch {
        try {
          setRuntime(getKolDb(), "attributionError", {
            at: Date.now(),
            reason: "intent_write_failed",
          });
        } catch {}
      }
    }
    const createCart =
      this.deps.createCart ??
      ((l: CartLineInput[]) =>
        cartCreate(
          l,
          fetch,
          input.locale,
          country,
          returnUrl,
          intent?.reference,
          input.diagnostics,
          input.shopifyTracking,
        ));
    try {
      const cart = await createCart(lines);
      // Market differences are diagnostic only. Always run the existing gift checks.
      const destination = country ?? marketCountry();
      const expectedCurrency = merchantCurrency(destination);
      const returnedCountry = cart.buyerIdentity?.countryCode;
      const returnedCurrency = cart.cost?.totalAmount?.currencyCode;
      if (
        expectedCurrency &&
        ((returnedCountry && returnedCountry !== destination) ||
          (returnedCurrency && returnedCurrency !== expectedCurrency))
      ) {
        observeCheckout(input.diagnostics, {
          type: "shopify_market_mismatch",
          data: {
            expectedCountry: destination,
            expectedCurrency,
            returnedCountry,
            returnedCurrency,
          },
        });
      }
      if (selectedGifts.size) {
        if (!cart.lines || cart.lines.pageInfo?.hasNextPage !== false)
          throw new Error("gift_cart_lines_unavailable");
        const confirmed = lineQuantities(
          cart.lines.nodes.map(({ merchandise, quantity }) => ({
            merchandiseId: merchandise.id,
            quantity,
          })),
        );
        const expected = lineQuantities(lines);
        const changedLine = [...expected].some(([id, quantity]) => confirmed.get(id) !== quantity);
        const tote = selectedGifts.get(TOTE_GIFT_CODE);
        const additionalTote = tote?.product.toteGift?.styles.some(
          ({ id }) => id !== tote.variantId && confirmed.has(id),
        );
        if (changedLine || additionalTote) throw new Error("gift_cart_lines_changed");
        for (const gift of selectedGifts.values()) {
          const cost = cart.lines.nodes.find(({ merchandise }) => merchandise.id === gift.variantId)
            ?.cost?.totalAmount;
          if (
            !cost ||
            !/^0+(?:\.0+)?$/.test(cost.amount) ||
            cost.currencyCode !== gift.product.currency
          )
            return {
              ok: false,
              status: 400,
              error: "gift_not_free",
              items: [{ code: gift.requestCode, reason: "gift_not_free" }],
            };
        }
      }
      if (intent) {
        try {
          bindCart(getKolDb(), intent.id, cart.id, cart.checkoutUrl);
        } catch {
          try {
            setRuntime(getKolDb(), "attributionError", {
              at: Date.now(),
              reason: "cart_binding_failed",
              intent: intent.id,
            });
          } catch {}
        }
      }
      return {
        ok: true,
        provider: "shopify",
        redirect: { kind: "redirect", url: cart.checkoutUrl },
      };
    } catch {
      console.error("shopify_cart_create_failed");
      return { ok: false, status: 502, error: "shopify_error" };
    }
  }

  async capture(): Promise<CaptureResult> {
    // Shopify hosts checkout + owns the order; nothing to capture here.
    return { ok: false, status: 409, error: "not_supported" };
  }

  async parseCallback(): Promise<CompletedPayment | null> {
    // Optional KOL accounting uses its dedicated HMAC inbox and Admin reconciliation.
    return null;
  }
}
