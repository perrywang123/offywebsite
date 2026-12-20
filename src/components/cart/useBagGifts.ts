"use client";

import { useEffect, useMemo } from "react";
import type { CartState } from "@/lib/cart";
import { isOrderGiftCode, SWAN_QUEEN_GIFT_CODE, type OrderGiftCode } from "@/lib/order-gifts";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import type { CartCatalogEntry } from "./CartProvider";
import { useOrderGiftEligibility } from "./useOrderGiftEligibility";

export type GiftNotice = {
  code: OrderGiftCode;
  reason: "style" | "unavailable" | "minimum" | "retry" | "quantity";
  missing?: number;
};

function useGiftReview(
  code: OrderGiftCode,
  lines: CartState,
  catalog: Record<string, CartCatalogEntry>,
  ready: boolean,
  failed: ReadonlySet<string>,
) {
  const gift = lines.find((line) => line.code === code);
  const hasPurchase = lines.some((line) => !isOrderGiftCode(line.code));
  const product = catalog[code];
  const missingStyle = code === TOTE_GIFT_CODE && !gift?.variantId;
  const eligibleForCheck =
    ready &&
    gift?.quantity === 1 &&
    hasPurchase &&
    !missingStyle &&
    product?.available &&
    !failed.has(code);
  const { data } = useOrderGiftEligibility(code, lines, Boolean(eligibleForCheck), catalog);
  return useMemo((): GiftNotice | "checking" | null => {
    if (!ready || !gift) return null;
    if (missingStyle) return { code, reason: "style" };
    if (gift.quantity !== 1 || !hasPurchase) return { code, reason: "quantity" };
    if (failed.has(code)) return { code, reason: "retry" };
    if (!product?.available) return { code, reason: "unavailable" };
    if (data === undefined) return "checking";
    if (!data) return { code, reason: "retry" };
    const missing = data.minimum - data.qualifyingQuantity;
    if (missing > 0) return { code, reason: "minimum", missing };
    if (
      !data.availableVariantIds.length ||
      (gift.variantId && !data.availableVariantIds.includes(gift.variantId))
    )
      return { code, reason: "unavailable" };
    return null;
  }, [code, ready, gift, missingStyle, hasPurchase, failed, product, data]);
}

// A failed gift read may be retried. Only confirmed invalid selections leave storage.
export function useBagGifts(
  lines: CartState,
  catalog: Record<string, CartCatalogEntry>,
  ready: boolean,
  failed: ReadonlySet<string>,
  exclude: (source: CartState, issues: GiftNotice[]) => void,
) {
  const tote = useGiftReview(TOTE_GIFT_CODE, lines, catalog, ready, failed);
  const swan = useGiftReview(SWAN_QUEEN_GIFT_CODE, lines, catalog, ready, failed);
  const issues = useMemo(
    () => [tote, swan].filter((item): item is GiftNotice => !!item && item !== "checking"),
    [tote, swan],
  );
  useEffect(() => {
    const invalid = issues.filter((item) => item.reason !== "retry");
    if (invalid.length) exclude(lines, invalid);
  }, [lines, issues, exclude]);
  return useMemo(
    () => ({
      checking: tote === "checking" || swan === "checking",
      lines: issues.length
        ? lines.filter((line) => !issues.some((issue) => issue.code === line.code))
        : lines,
      issues,
    }),
    [lines, issues, tote, swan],
  );
}
