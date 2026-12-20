"use client";

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import type { CartLine } from "@/lib/cart";
import { isOrderGiftCode, type OrderGiftCode } from "@/lib/order-gifts";
import { SHOPIFY_VARIANT_ID, TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { useOptionalMarket } from "@/components/market/MarketProvider";

const eligibilitySchema = z.object({
  minimum: z.number().int().positive(),
  qualifyingQuantity: z.number().int().nonnegative(),
  availableVariantIds: z.array(z.string().regex(SHOPIFY_VARIANT_ID)),
});

type Eligibility = z.infer<typeof eligibilitySchema>;

export function useOrderGiftEligibility(
  code: OrderGiftCode,
  lines: readonly CartLine[],
  enabled = true,
  snapshot?: object,
) {
  const market = useOptionalMarket();
  const country = market?.state.country;
  const ready = market?.ready ?? true;
  const reloadDestination = market?.reloadDestination;
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ key: object; data: Eligibility | null }>();
  const body = JSON.stringify(lines.filter(({ code }) => !isOrderGiftCode(code)));
  // Ignore stale checks after re-opening the bag or refreshing the market catalog.
  const key = useMemo(
    () => ({ code, country, body, attempt, snapshot, enabled, ready }),
    [code, country, body, attempt, snapshot, enabled, ready],
  );

  useEffect(() => {
    if (!enabled || !ready) return;
    const controller = new AbortController();
    const check = async () => {
      try {
        const path =
          code === TOTE_GIFT_CODE ? "/api/cart/tote-gift" : `/api/cart/order-gift/${code}`;
        const response = await fetch(path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(country ? { "X-Offy-Expected-Country": country } : {}),
          },
          body,
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (response.status === 409 && !controller.signal.aborted) reloadDestination?.(true);
        if (!response.ok) throw new Error("gift_rules_unavailable");
        const data = eligibilitySchema.parse(await response.json());
        if (!controller.signal.aborted) setSettled({ key, data });
      } catch {
        if (!controller.signal.aborted) setSettled({ key, data: null });
      }
    };
    void check();
    return () => controller.abort();
  }, [body, code, country, enabled, key, ready, reloadDestination]);

  const data = ready && enabled && settled?.key === key ? settled.data : undefined;
  return { data, retry: () => setAttempt((value) => value + 1) };
}
