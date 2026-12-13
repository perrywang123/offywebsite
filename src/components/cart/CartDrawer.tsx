"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { CountryTrigger } from "@/components/market/CountrySelector";
import { UnavailableBagLine } from "@/components/cart/UnavailableBagLine";
import { CommerceUnavailable } from "@/components/CommerceUnavailable";
import { ProductStatusNotice } from "@/components/product/ProductStatusNotice";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cartTotal, formatPrice } from "@/lib/pricing";
import { useCart, type CartCatalogEntry } from "./CartProvider";
import { useCheckoutRedirect } from "./useCheckoutRedirect";
import { BagCheckoutBlocked } from "./BagCheckoutBlocked";
import { useScrollLock } from "@/hooks/useScrollLock";
import type { CartLine } from "@/lib/cart";
import { TOTE_GIFT_CODE, toteGiftPath } from "@/lib/tote-gift";
import { BagGiftNotice, useBagGiftChecks } from "./BagGiftNotice";
import { SWAN_QUEEN_GIFT_CODE } from "@/lib/order-gifts";

export function CartDrawer() {
  const {
    lines,
    catalog,
    catalogLoaded,
    catalogStatus,
    refresh,
    isOpen,
    mounted,
    close,
    setQty,
    remove,
  } = useCart();
  const locale = useLocale();
  const t = useTranslations("common.cart");
  const ta = useTranslations("common.actions");
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Checkout验证失败留在原地，购物袋内容保留。

  const checkout = useCheckoutRedirect(refresh);
  const giftChecks = useBagGiftChecks(lines, isOpen && catalogStatus === "ready");
  const removeLine = (code: string) => {
    checkout.clearBlocked();
    remove(code);
  };
  const changeQuantity = (code: string, quantity: number) => {
    checkout.clearBlocked();
    setQty(code, quantity);
  };

  // 打开时焦点移入抽屉(关闭按钮),Escape 关闭 —— WAI-ARIA Dialog 规范。
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const targets = Array.from(
          panelRef.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled)",
          ) ?? [],
        );
        const first = targets[0],
          last = targets.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previous?.isConnected) previous.focus();
    };
  }, [isOpen, close]);

  // 打开期间锁住页面滚动:否则手指在抽屉里滑到底后继续滑,背景页会跟着滚
  // (移动端"抽屉没关但页面跑了"的经典问题,方案 #37)。
  useScrollLock(isOpen);

  // `catalog`(来自 /api/products 实时拉取)未加载完成前不做"商品不存在"的
  // 判定,避免把"数据还没到"误判成"购物车是空的"闪烁一下。
  const items = lines
    .map((line) => ({ line, product: catalog[line.code] }))
    .filter((x): x is { line: CartLine; product: CartCatalogEntry } => Boolean(x.product));

  // 逐行按**该行自己的币种**格式化(价格来自 /api/products,已按访客市场返回);
  // 小计交给 cartTotal:它绝不会把不同币种的金额相加,而是置位 mixed 让我们提示。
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
  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="cart-overlay bg-ink/40 absolute inset-0 backdrop-blur-sm"
        data-open={isOpen}
        onClick={close}
      />
      {/* `w-full` 的抽屉在窄屏把遮罩压成 0 宽 —— 顾客点不到遮罩就退不出去
          (方案 #32)。88% 与同仓 MobileNav 的 `w-4/5` 同源,给遮罩留出可点区域;
          `max-w-md` 让 ≥1024px 仍然是原来的 448px(桌面表现不变)。
          高度用 dvh:地址栏/工具栏收放时抽屉要跟着变,否则底部的 Checkout
          会被浏览器工具栏压住(方案 #21/#36);不支持 dvh 的浏览器保留 h-full。 */}
      <aside
        ref={panelRef}
        className="cart-drawer bg-cream absolute top-0 right-0 flex h-full w-[88%] max-w-md flex-col shadow-2xl supports-[height:100dvh]:h-dvh"
        data-open={isOpen}
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
      >
        <header className="border-cream-line safe-t flex items-center justify-between border-b px-4 pb-4 lg:px-6">
          <h2 className="text-base font-semibold tracking-[var(--tracking-14)] uppercase">
            {t("title")} ({lines.length})
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label={ta("close")}
            className="focus-ring text-ink-muted hover:bg-cream-deep flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          >
            ✕
          </button>
        </header>

        {catalogStatus === "unavailable" ? (
          <div className="flex-1 overflow-y-auto">
            <CommerceUnavailable scene="drawer" retry={refresh} />
          </div>
        ) : !catalogLoaded ? (
          <div className="text-ink-muted flex flex-1 items-center justify-center px-4 text-center text-sm lg:px-6">
            {t("loading")}
          </div>
        ) : lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center lg:px-6">
            <p className="text-base font-medium">{t("empty")}</p>
            <p className="text-ink-muted text-sm">{t("emptyHint")}</p>
            <Link
              href="/products"
              onClick={close}
              className="bg-ink text-cream mt-2 inline-flex h-12 items-center justify-center rounded-full px-6 text-sm font-medium"
            >
              {ta("continueShopping")}
            </Link>
          </div>
        ) : (
          <>
            <ul className="divide-cream-line flex-1 divide-y overflow-y-auto overscroll-contain">
              {missing.map((line) => (
                <UnavailableBagLine
                  key={line.code}
                  quantity={line.quantity}
                  toteGift={line.code === TOTE_GIFT_CODE}
                  onChooseStyle={close}
                  onRemove={() => removeLine(line.code)}
                />
              ))}
              {items.map(({ line, product }) => (
                <li key={line.code} className="flex gap-4 p-4">
                  <div className="rounded-soft bg-paper relative h-24 w-20 shrink-0 overflow-hidden">
                    {product.images[0] && (
                      <Image
                        src={product.images[0]}
                        alt={locale === "zh" ? product.name.zh : product.name.en}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    {/* 线上有 49 字符的长商品名(方案 #41):不夹住的话行高在
                        52px↔12px 之间抖,价格与步进器的间距跟着乱跳。 */}
                    <p className="line-clamp-2 text-sm font-medium">
                      {locale === "zh" ? product.name.zh : product.name.en}
                    </p>
                    <p className="text-ink-muted text-sm tabular-nums">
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
                        onClick={close}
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
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                      {/* 步进器 32 → 44px,并且两个按钮之间留 gap-1:原来 −/+ 相邻,
                          减数量时很容易误触到加数量(方案 #33/#20)。 */}
                      <div className="border-sand flex items-center gap-1 rounded-full border">
                        <button
                          type="button"
                          onClick={() => changeQuantity(line.code, line.quantity - 1)}
                          className="text-ink-soft h-11 w-11"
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
                          className="text-ink-soft h-11 w-11 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.code)}
                        className="link-line tap-target--quiet text-xs"
                      >
                        {t("remove")}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <footer className="border-cream-line bg-cream-deep safe-b border-t px-4 pt-4 lg:px-6 lg:pt-6 lg:pb-6">
              <CountryTrigger variant="bag" onOpen={close} />
              <div className="mb-4 flex justify-between text-sm font-semibold">
                <span>{t("subtotal")}</span>
                <span className="tabular-nums">
                  {subtotal.mixed || missing.length > 0 || hasOnHoldItems
                    ? "—"
                    : formatPrice(subtotal.cents, subtotal.currency, locale)}
                </span>
              </div>
              <div className="mb-5 flex items-center gap-3">
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-ink h-5 w-5 shrink-0"
                >
                  <path d="M3 4h2l2.4 11.4A2 2 0 0 0 9.4 17h8.7a2 2 0 0 0 2-1.6L22 7H6" />
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="18" cy="21" r="1" />
                </svg>
                <div className="border-cream-line text-ink-soft min-w-0 space-y-1 border-l pl-3 text-xs leading-[1.6] text-balance">
                  <p>{t("shippingWorldwide")}</p>
                  <p>{t("shippingUsException")}</p>
                </div>
              </div>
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
              {/* 4xx:服务端点名了买不了的商品 → **不跳转**,在这里说清是哪一件、
                  下一步做什么,顾客把商品移除后可以原地重试(方案 P0-3)。
                  界面上永远不出现 invalid_items / checkout_failed 这类原始码。 */}
              {checkout.blocked && (
                <BagCheckoutBlocked items={checkout.blocked} catalog={catalog} />
              )}
              <BagGiftNotice checks={giftChecks} />
              {/* 这是一次"动作"(建 Shopify cart 后整页跳走),不是站内导航,
                  所以用 button;键盘可达性由原生 button 保证(Tab / Enter / Space)。
                  加载中 disabled + aria-busy:既挡住连点,也让读屏知道正在处理。 */}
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
                className="bg-accent text-cream hover:bg-accent-deep flex h-12 w-full items-center justify-center rounded-full text-sm font-medium transition-colors disabled:opacity-70"
              >
                {checkout.pending ? t("checkoutRedirecting") : ta("checkout")}
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
