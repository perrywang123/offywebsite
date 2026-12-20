"use client";

import { useTranslations } from "next-intl";
import { AddToCartButton } from "@/components/cart/AddToCartButton";
import { useCart } from "@/components/cart/CartProvider";
import { useCheckoutRedirect } from "@/components/cart/useCheckoutRedirect";
import { useOptionalMarket } from "@/components/market/MarketProvider";
import type { ProductPurchaseStatus } from "@/lib/catalog/purchase-status";
import { withoutOfferCountry, type MerchantCountry } from "@/lib/merchant-market";
import { ProductStatusNotice } from "./ProductStatusNotice";

export interface PurchaseActionsProps {
  code: string;
  offerCountry?: MerchantCountry;
  isAvailable: boolean;
  isUpcoming: boolean;
  purchaseStatus?: ProductPurchaseStatus;
  maxQuantityPerOrder?: 1;
}

/** Same checkout path as the bag; the submitted list deliberately excludes saved bag lines. */
export function PurchaseActions({
  code,
  offerCountry,
  isAvailable,
  isUpcoming,
  purchaseStatus,
  maxQuantityPerOrder,
}: PurchaseActionsProps) {
  const t = useTranslations("product");
  const ta = useTranslations("common.actions");
  const market = useOptionalMarket();
  const checkout = useCheckoutRedirect(undefined, "buy-now");
  const { catalog, lines } = useCart();
  const onHold =
    purchaseStatus?.kind === "on-hold" ||
    catalog[code]?.purchaseStatus?.kind === "on-hold" ||
    checkout.blocked?.some(({ reason }) => reason === "product_on_hold");
  if (onHold) return <ProductStatusNotice status={{ kind: "on-hold" }} className="py-1.5" />;

  if (isUpcoming) return null;
  const offerPending = Boolean(
    offerCountry && market && (!market.ready || market.resolving || market.saving),
  );
  const statusNotice = isAvailable && purchaseStatus && (
    <ProductStatusNotice
      status={purchaseStatus}
      explainBackorder={Boolean(offerCountry)}
      className="mb-2.5"
    />
  );
  if (isAvailable && offerCountry && market && offerCountry !== market.state.country) {
    const reviewBag = lines.length > 0;
    return (
      <div>
        {statusNotice}
        <p className="text-ink-soft mb-2 text-sm">
          {t(reviewBag ? "offer.reviewBag" : "offer.confirm", { country: offerCountry })}
        </p>
        {market.error && (
          <p role="alert" className="text-error mb-2 text-sm">
            {market.error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            className="border-ink min-h-12 rounded-full border px-2 text-sm font-medium disabled:opacity-60"
            disabled={offerPending}
            onClick={() => window.location.replace(withoutOfferCountry(window.location.href))}
          >
            {t("offer.keep", { country: market.state.country })}
          </button>
          <button
            type="button"
            className="bg-accent text-cream min-h-12 rounded-full px-2 text-sm font-medium disabled:opacity-60"
            disabled={offerPending}
            onClick={() => void market.save(offerCountry, reviewBag)}
          >
            {t("offer.switch", { country: offerCountry })}
          </button>
        </div>
      </div>
    );
  }
  const mustRefresh = checkout.destinationChanged || checkout.blocked !== null;
  const buy = () => void checkout.startCheckout([{ code, quantity: 1 }]);
  return (
    <div>
      {mustRefresh ? (
        <p role="alert" className="text-error mb-3 text-xs leading-relaxed">
          {checkout.destinationChanged ? t("buyNowDestinationChanged") : t("buyNowUnavailable")}{" "}
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => window.location.reload()}
          >
            {t("refreshProduct")}
          </button>
        </p>
      ) : checkout.failed ? (
        <p role="alert" className="text-error mb-3 text-xs leading-relaxed">
          {t("buyNowFailed")}
        </p>
      ) : null}
      {statusNotice}
      <div className="grid grid-cols-2 gap-2.5">
        <AddToCartButton
          code={code}
          maxQuantityPerOrder={maxQuantityPerOrder}
          variant="outline"
          disabled={checkout.pending || !isAvailable || offerPending}
          disabledLabel={ta("addToBag")}
          className="min-w-0 px-2"
        />
        <button
          type="button"
          onClick={buy}
          disabled={
            checkout.pending ||
            !isAvailable ||
            mustRefresh ||
            offerPending ||
            (market ? !market.ready : false)
          }
          aria-busy={checkout.pending}
          aria-label={checkout.pending ? t("openingCheckout") : undefined}
          className="bg-accent text-cream hover:bg-accent-deep inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-full px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
        >
          {checkout.pending && (
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 animate-spin rounded-full border border-current border-r-transparent motion-reduce:animate-none"
            />
          )}
          {!isAvailable
            ? t("outOfStock")
            : checkout.pending
              ? t("opening")
              : checkout.failed
                ? t("tryAgain")
                : t("buyNow")}
        </button>
      </div>
    </div>
  );
}
