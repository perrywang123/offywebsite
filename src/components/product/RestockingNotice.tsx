import { useTranslations } from "next-intl";

export function RestockingNotice({ className }: { className: string }) {
  const t = useTranslations("product");
  return (
    <p
      className={`text-ink-soft flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug ${className}`}
    >
      <span className="rounded bg-[#f1e7db] px-2 py-[3px] text-xs leading-tight font-semibold text-[#67492e]">
        {t("restocking.label")}
      </span>
      <span>{t("restocking.shippingHint")}</span>
    </p>
  );
}
