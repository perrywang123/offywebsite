"use client";

import { Link } from "@/i18n/navigation";
import type { CartLine } from "@/lib/cart";
import { isOrderGiftCode } from "@/lib/order-gifts";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import type { CheckoutRedirectState } from "./useCheckoutRedirect";
import type { GiftNotice } from "./useBagGifts";

const name = (code: string) => (code === TOTE_GIFT_CODE ? "tote" : "SWAN QUEEN");

export function checkoutLabel(notices: GiftNotice[], fallback: string) {
  if (!notices.length) return fallback;
  return notices.length > 1
    ? "Checkout without gifts"
    : "Checkout without " + name(notices[0].code);
}

function message({ code, reason, missing }: GiftNotice) {
  const label = code === TOTE_GIFT_CODE ? "Tote gift" : "SWAN QUEEN";
  switch (reason) {
    case "style":
      return "Tote gift removed. Please choose a style to claim it.";
    case "minimum":
      return `${label} removed. Add ${missing} more eligible OFFY${missing === 1 ? "" : "s"} to claim it.`;
    case "quantity":
      return (
        label + " removed. Gifts require a qualifying purchase and are limited to one per order."
      );
    case "unavailable":
      return code === TOTE_GIFT_CODE
        ? "Your tote style is unavailable and has been removed."
        : "SWAN QUEEN is unavailable and has been removed.";
    case "retry":
      return "We couldn’t verify your " + name(code) + " gift. Retry or continue without it.";
  }
}

export function BagGiftNotice({
  notices,
  refresh,
  close,
}: {
  notices: GiftNotice[];
  refresh: () => Promise<boolean>;
  close?: () => void;
}) {
  return notices.map((notice) => {
    const { code, reason } = notice;
    const shop = reason === "minimum" || reason === "quantity";
    const action =
      "tap-target--quiet inline-flex items-center underline underline-offset-4 font-medium text-ink";
    return (
      <div
        key={code}
        className="border-cream-line text-ink-soft border-t pt-3 text-sm leading-snug"
      >
        <p role="status">{message(notice)}</p>
        {reason === "retry" ? (
          <button type="button" className={action} onClick={() => void refresh()}>
            Recheck gift
          </button>
        ) : (
          <Link className={action} href={shop ? "/products" : "/products/" + code} onClick={close}>
            {shop ? "Shop OFFYs" : code === TOTE_GIFT_CODE ? "Choose a style" : "View gift"}
          </Link>
        )}
      </div>
    );
  });
}

// A final Shopify rejection can arrive after a successful bag check. Never
// resubmit automatically or remove a different, verified gift from the order.
export function GiftCheckoutFallback({
  checkout,
  lines,
  disabled,
}: {
  checkout: CheckoutRedirectState;
  lines: CartLine[];
  disabled: boolean;
}) {
  const rejected = checkout.blocked?.filter((item) => isOrderGiftCode(item.code)) ?? [];
  const omit = lines.filter(
    (line) =>
      isOrderGiftCode(line.code) &&
      (checkout.failed || rejected.some((item) => item.code === line.code)),
  );
  if (!omit.length || !lines.some((line) => !isOrderGiftCode(line.code))) return null;
  const next = lines.filter((line) => !omit.includes(line));
  return (
    <button
      type="button"
      disabled={disabled}
      className="tap-target--quiet text-ink mb-2 w-full text-sm font-medium underline underline-offset-4 disabled:opacity-50"
      onClick={() => void checkout.startCheckout(next)}
    >
      {omit.length > 1 ? "Checkout without gifts" : "Checkout without " + name(omit[0].code)}
    </button>
  );
}
