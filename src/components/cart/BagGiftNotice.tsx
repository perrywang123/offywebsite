"use client";

import type { CartLine } from "@/lib/cart";
import { orderGiftNames, SWAN_QUEEN_GIFT_CODE, type OrderGiftCode } from "@/lib/order-gifts";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { useOrderGiftEligibility } from "./useOrderGiftEligibility";

type Check = ReturnType<typeof useOrderGiftEligibility>;

function getNotice(code: OrderGiftCode, { data, retry }: Check, variant?: string) {
  const name = code === TOTE_GIFT_CODE ? "tote gift" : orderGiftNames[code];
  if (data === undefined) return { code, message: `Checking ${name} eligibility…` };
  if (data === null)
    return {
      code,
      message: `Could not verify ${name}. Recheck it or remove it to continue.`,
      retry,
    };
  if (!data.availableVariantIds.length || (variant && !data.availableVariantIds.includes(variant)))
    return {
      code,
      message:
        code === TOTE_GIFT_CODE
          ? "Choose an available tote style or remove the gift to continue."
          : "SWAN QUEEN is unavailable as a gift. Remove it to continue.",
    };
  const missing = data.minimum - data.qualifyingQuantity;
  return missing > 0
    ? {
        code,
        message: `Add ${missing} more eligible OFFY${missing === 1 ? "" : "s"} or remove the ${name} to continue.`,
      }
    : null;
}

export function useBagGiftChecks(lines: readonly CartLine[], active: boolean) {
  const tote = active ? lines.find((line) => line.code === TOTE_GIFT_CODE)?.variantId : undefined;
  const swan = active && lines.some((line) => line.code === SWAN_QUEEN_GIFT_CODE);
  const toteCheck = useOrderGiftEligibility(TOTE_GIFT_CODE, lines, Boolean(tote));
  const swanCheck = useOrderGiftEligibility(SWAN_QUEEN_GIFT_CODE, lines, swan);
  return [
    tote ? getNotice(TOTE_GIFT_CODE, toteCheck, tote) : null,
    swan ? getNotice(SWAN_QUEEN_GIFT_CODE, swanCheck) : null,
  ].filter((notice) => notice !== null);
}

export function BagGiftNotice({ checks }: { checks: ReturnType<typeof useBagGiftChecks> }) {
  return checks.map(({ code, message, retry }) => (
    <p key={code} role="status" className="text-ink-soft mb-3 text-xs leading-relaxed">
      {message}{" "}
      {retry && (
        <button type="button" className="underline" onClick={retry}>
          Recheck gift
        </button>
      )}
    </p>
  ));
}
