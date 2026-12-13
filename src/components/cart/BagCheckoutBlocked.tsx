"use client";

import { useLocale, useTranslations } from "next-intl";
import type { CartCatalogEntry } from "./CartProvider";
import type { CheckoutBlockedItem } from "./useCheckoutRedirect";
import { SWAN_QUEEN_GIFT_CODE } from "@/lib/order-gifts";

export function BagCheckoutBlocked({
  items,
  catalog,
}: {
  items: CheckoutBlockedItem[];
  catalog: Record<string, CartCatalogEntry>;
}) {
  const locale = useLocale();
  const t = useTranslations("common.cart");
  const limited = items.filter((item) => item.reason === "purchase_limit_exceeded");
  const held = items.filter((item) => item.reason === "product_on_hold");
  const unavailable = items.filter(
    (item) =>
      !item.reason || item.reason === "unknown_items" || item.reason === "unavailable_items",
  );
  const names = (lines: CheckoutBlockedItem[]) =>
    lines.map(({ code }) => catalog[code]?.name[locale === "zh" ? "zh" : "en"] ?? code).join(", ");

  return (
    <div role="alert" className="text-error mb-3 space-y-1 text-xs">
      {limited.length > 0 && <p>{t("checkoutPurchaseLimit", { items: names(limited) })}</p>}
      {held.length > 0 && <p>{t("checkoutOnHold", { items: names(held) })}</p>}
      {unavailable.length > 0 && <p>{t("checkoutBlocked", { items: names(unavailable) })}</p>}
      {items
        .filter(({ reason }) => reason === "gift_not_qualified")
        .map(({ code, minimum }) => (
          <p key={code}>
            {code === SWAN_QUEEN_GIFT_CODE
              ? `Reach ${minimum ?? "the required number of"} eligible OFFYs or remove SWAN QUEEN to continue.`
              : "Add three eligible OFFYs or remove the tote gift to continue."}
          </p>
        ))}
      {items.some(({ reason }) => reason === "gift_not_free") && (
        <p>Shopify could not confirm SWAN QUEEN is free. Remove the gift or try again.</p>
      )}
      {items.some(({ reason }) => reason === "gift_style_required") && (
        <p>Choose an available tote style or remove the gift to continue.</p>
      )}
      {items.length === 0 && <p>{t("checkoutBlockedGeneric")}</p>}
    </div>
  );
}
