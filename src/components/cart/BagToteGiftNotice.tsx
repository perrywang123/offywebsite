"use client";

import type { CartLine } from "@/lib/cart";
import { TOTE_GIFT_CODE, TOTE_GIFT_MINIMUM } from "@/lib/tote-gift";
import { useToteGiftEligibility } from "./useToteGiftEligibility";

export function useBagToteGiftCheck(lines: readonly CartLine[], active: boolean) {
  const gift = lines.find((line) => line.code === TOTE_GIFT_CODE);
  const variantId = active ? gift?.variantId : undefined;
  const { data, retry } = useToteGiftEligibility(lines, Boolean(variantId));
  let message = null;
  if (variantId) {
    if (data === undefined) message = "Checking tote gift eligibility…";
    else if (data === null)
      message = "Could not verify the tote gift. Recheck it or remove it to continue.";
    else if (!data.availableVariantIds.includes(variantId))
      message = "Choose an available tote style or remove the gift to continue.";
    else if (data.qualifyingQuantity < TOTE_GIFT_MINIMUM)
      message = "Add eligible OFFYs to reach three or remove the tote gift to continue.";
  }
  return { message, retry: variantId && data === null ? retry : undefined };
}

export function BagToteGiftNotice({ check }: { check: ReturnType<typeof useBagToteGiftCheck> }) {
  if (!check.message) return null;
  return (
    <p role="status" className="text-ink-soft mb-3 text-xs leading-relaxed">
      {check.message}{" "}
      {check.retry && (
        <button type="button" className="underline" onClick={check.retry}>
          Recheck gift
        </button>
      )}
    </p>
  );
}
