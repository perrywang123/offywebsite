"use client";

import Image from "next/image";
import { CountryTrigger } from "@/components/market/CountrySelector";
import { UnavailableBagLine } from "@/components/cart/UnavailableBagLine";
import { CommerceUnavailable } from "@/components/CommerceUnavailable";
import { ProductStatusNotice } from "@/components/product/ProductStatusNotice";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cartTotal, formatPrice } from "@/lib/pricing";
import { useCart, type CartCatalogEntry } from "@/components/cart/CartProvider";
import { useCheckoutRedirect } from "@/components/cart/useCheckoutRedirect";
import { BagCheckoutBlocked } from "@/components/cart/BagCheckoutBlocked";
import { BagGiftNotice, useBagGiftChecks } from "@/components/cart/BagGiftNotice";
import type { CartLine } from "@/lib/cart";
import { TOTE_GIFT_CODE, toteGiftPath } from "@/lib/tote-gift";
import { SWAN_QUEEN_GIFT_CODE } from "@/lib/order-gifts";

export default function CartPage() {
  // 否则本地完全没有记录的新商品(如本次新发现的 noir/wander/fable 等)
  // 加入购物车后会在这个页面被静默过滤掉,表现为"购物车显示是空的"。
  const { lines, catalog, catalogLoaded, catalogStatus, refresh, setQty, remove } = useCart();
  const locale = useLocale();
  const t = useTranslations("common.cart");
  const ta = useTranslations("common.actions");
  // 与购物袋抽屉保持同一条链路:直接去 Shopify 结算页,失败时原地重试。
  const checkout = useCheckoutRedirect(refresh);
  const giftChecks = useBagGiftChecks(lines, catalogStatus === "ready");
  const removeLine = (code: string) => {
    checkout.clearBlocked();
    remove(code);
  };
  const changeQuantity = (code: string, quantity: number) => {
    checkout.clearBlocked();
    setQty(code, quantity);
  };

  const items = lines
    .map((line) => ({ line, product: catalog[line.code] }))
    .filter((x): x is { line: CartLine; product: CartCatalogEntry } => Boolean(x.product));

  // 行价按各行自己的币种显示;小计由 cartTotal 汇总(混币时不硬加,只置位提示)。
  const subtotal = cartTotal(
    items.map((x) => ({
      priceCents: x.line.code === SWAN_QUEEN_GIFT_CODE ? 0 : x.product.priceCents,
      currency: x.product.currency,
      quantity: x.line.quantity,
    })),
  );

  const missing = lines.filter((line) => !catalog[line.code]);
  const overPurchaseLimit = items.some(
    ({ line, product }) =>
      product.maxQuantityPerOrder !== undefined && line.quantity > product.maxQuantityPerOrder,
  );
  const hasOnHoldItems = items.some(({ product }) => product.purchaseStatus?.kind === "on-hold");
  const hasSoldOutItems = items.some(
    ({ product }) => !product.available && product.purchaseStatus?.kind !== "on-hold",
  );
  if (catalogStatus === "unavailable")
    return (
      <div className="container-site section-y">
        <h1 className="font-display mb-8 text-4xl font-semibold">{t("title")}</h1>
        <CommerceUnavailable scene="bag" retry={refresh} />
      </div>
    );

  if (!catalogLoaded) {
    return (
      <div className="container-site section-y text-ink-muted text-center text-sm lg:py-12">
        {t("loading")}
      </div>
    );
  }

  return (
    <div className="container-site section-y lg:py-12">
      <h1 className="font-display mb-8 text-4xl font-semibold">{t("title")}</h1>

      {lines.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-ink-soft text-lg">{t("empty")}</p>
          <p className="text-ink-muted mt-2 text-sm">{t("emptyHint")}</p>
          <Link
            href="/products"
            className="bg-ink text-paper mt-6 inline-flex h-12 items-center justify-center rounded-full px-6 text-sm font-medium"
          >
            {ta("continueShopping")}
          </Link>
        </div>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[2fr_1fr]">
          <ul className="divide-sand divide-y">
            {missing.map((line) => (
              <UnavailableBagLine
                key={line.code}
                quantity={line.quantity}
                toteGift={line.code === TOTE_GIFT_CODE}
                onRemove={() => removeLine(line.code)}
              />
            ))}
            {items.map(({ line, product }) => (
              <li key={line.code} className="flex gap-4 py-6">
                <div className="bg-cream-deep relative h-32 w-24 shrink-0 overflow-hidden rounded-lg">
                  {product.images[0] && (
                    <Image
                      src={product.images[0]}
                      alt={locale === "zh" ? product.name.zh : product.name.en}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="font-medium">
                    {locale === "zh" ? product.name.zh : product.name.en}
                  </p>
                  <p className="text-ink-muted text-sm">
                    {product.styleName
                      ? `Gift · ${product.styleName}`
                      : line.code === SWAN_QUEEN_GIFT_CODE
                        ? "Gift"
                        : formatPrice(product.priceCents, product.currency, locale)}
                  </p>
                  {product.purchaseStatus && (
                    <ProductStatusNotice
                      status={product.purchaseStatus}
                      compact={product.purchaseStatus.kind === "on-hold"}
                      className="mt-1 mb-2"
                    />
                  )}
                  {product.styleName && product.purchaseStatus?.kind !== "on-hold" && (
                    <Link
                      href={toteGiftPath(line.variantId)}
                      className="link-line tap-target--quiet self-start text-xs"
                    >
                      Change style
                    </Link>
                  )}
                  {product.maxQuantityPerOrder !== undefined && (
                    <p
                      className={`mt-1 text-xs ${line.quantity > product.maxQuantityPerOrder ? "text-error" : "text-ink-soft"}`}
                    >
                      {t(
                        line.quantity > product.maxQuantityPerOrder
                          ? "orderLimitAdjust"
                          : "orderLimit",
                      )}
                    </p>
                  )}
                  {/* 与抽屉同一套值(方案 #34):步进器 36 → 44px,两个按钮之间
                      留 gap-1,Remove 用 .tap-target--quiet 拿到 44px 命中区
                      而不改变视觉行高。
                      `flex-wrap` 是 320px 上的必要兜底:44×3 + 36 + Remove 的
                      最小内容宽合计 203px,加上缩略图与 gap 就是 315px,
                      在 320 屏(版心 288)里放不下 —— 实测整页横向溢出 11px。
                      375px 起有足够空间,不会换行。 */}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                    <div className="border-sand flex items-center gap-1 rounded-full border">
                      <button
                        type="button"
                        onClick={() => changeQuantity(line.code, line.quantity - 1)}
                        className="text-ink-soft h-11 w-11 lg:h-9 lg:w-9"
                      >
                        −
                      </button>
                      <span className="w-9 text-center text-sm">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line.code, line.quantity + 1)}
                        disabled={
                          product.purchaseStatus?.kind === "on-hold" ||
                          (product.maxQuantityPerOrder !== undefined &&
                            line.quantity >= product.maxQuantityPerOrder)
                        }
                        className="text-ink-soft h-11 w-11 disabled:opacity-40 lg:h-9 lg:w-9"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLine(line.code)}
                      className="tap-target--quiet text-ink-muted hover:text-ink px-2 text-xs underline"
                    >
                      {t("remove")}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className="bg-paper h-fit rounded-2xl p-6">
            <CountryTrigger variant="bag" />
            <div className="mb-4 flex justify-between font-medium">
              <span>{t("subtotal")}</span>
              <span className="tabular-nums">
                {subtotal.mixed || missing.length > 0 || hasOnHoldItems
                  ? "—"
                  : formatPrice(subtotal.cents, subtotal.currency, locale)}
              </span>
            </div>
            {subtotal.mixed && <p className="text-ink-muted mb-4 text-xs">{t("mixedCurrency")}</p>}
            {hasOnHoldItems && (
              <p role="status" className="text-ink-soft mb-3 text-sm">
                {t("removeOnHold")}
              </p>
            )}
            {hasSoldOutItems && (
              <p role="status" className="text-ink-soft mb-3 text-sm">
                Some items are sold out. Remove them to continue.
              </p>
            )}
            {subtotal.mixed && <p className="text-ink-soft mb-3 text-sm">{t("mixedCurrency")}</p>}
            {checkout.destinationChanged && (
              <p role="alert" className="text-error mb-3 text-sm">
                Your shipping destination changed in another tab. Refresh this page to review your
                bag before checkout.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => window.location.reload()}
                >
                  Refresh page
                </button>
              </p>
            )}
            {checkout.failed && (
              <p role="alert" className="text-error mb-3 text-xs">
                {t("checkoutFallback")}
              </p>
            )}
            {/* 4xx:服务端点名买不了的商品 → 不跳转,留在原地指名并让顾客重试
                (方案 P0-3 / R12:两个调用点都必须处理,否则这里会变成
                "提示了但不跳转"的死界面)。 */}
            {checkout.blocked && <BagCheckoutBlocked items={checkout.blocked} catalog={catalog} />}
            <BagGiftNotice checks={giftChecks} />
            {/* 直接建 Shopify cart 并整页跳转到其结算页;加载中禁用 + aria-busy 防连点。 */}
            <button
              type="button"
              onClick={() => void checkout.startCheckout(items.map(({ line }) => line))}
              disabled={
                checkout.pending ||
                missing.length > 0 ||
                overPurchaseLimit ||
                giftChecks.length > 0 ||
                subtotal.mixed ||
                hasOnHoldItems ||
                hasSoldOutItems
              }
              aria-busy={checkout.pending}
              className="bg-accent text-paper hover:bg-accent-deep flex h-12 w-full items-center justify-center rounded-full text-sm font-medium transition-colors disabled:opacity-70"
            >
              {checkout.pending ? t("checkoutRedirecting") : ta("checkout")}
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
