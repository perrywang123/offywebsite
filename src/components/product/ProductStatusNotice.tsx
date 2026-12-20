import { useLocale, useTranslations } from "next-intl";
import type { ProductPurchaseStatus } from "@/lib/catalog/purchase-status";

export function ProductStatusNotice({
  status,
  compact = false,
  explainBackorder = false,
  className = "",
}: {
  status: ProductPurchaseStatus;
  compact?: boolean;
  explainBackorder?: boolean;
  className?: string;
}) {
  const t = useTranslations("product");
  const locale = useLocale();
  const restocking = status.kind === "restocking";
  let hint: string | undefined;
  if (restocking && status.expectedShipDate) {
    // Shopify's date is a calendar day. Format in UTC so the day cannot shift with the browser.
    const formatter = new Intl.DateTimeFormat(locale, {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      ...(compact ? {} : { year: "numeric" }),
    });
    const date = formatter.format(new Date(`${status.expectedShipDate}T00:00:00Z`));
    hint = t(
      compact
        ? "restocking.shortDate"
        : explainBackorder && !status.firstRelease
          ? "restocking.backorder"
          : "restocking.expectedDate",
      { date },
    );
  } else if (!compact) {
    hint = t(restocking ? "restocking.shippingHint" : "onHold.purchaseHint");
  }

  return (
    <p
      className={`text-ink-soft flex flex-wrap items-center gap-x-2 gap-y-1 leading-snug ${compact ? "text-[11px]" : "text-[13px]"} ${className}`}
    >
      <span
        className={`rounded py-[3px] leading-tight font-semibold whitespace-nowrap ${compact ? "px-1 text-[11px] sm:px-1.5" : "px-2 text-xs"} ${restocking ? "bg-[#f1e7db] text-[#67492e]" : "bg-cream-deep text-ink"}`}
      >
        {t(restocking ? "restocking.label" : "onHold.label")}
      </span>
      {hint && <span>{hint}</span>}
    </p>
  );
}
