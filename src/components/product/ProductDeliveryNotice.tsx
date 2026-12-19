import { useTranslations } from "next-intl";

export function ProductDeliveryNotice({
  deliveryWindow,
  className = "",
}: {
  deliveryWindow: string;
  className?: string;
}) {
  const t = useTranslations("product");

  return (
    <p
      data-product-delivery
      className={`text-ink-soft flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] leading-[1.45] tracking-[0.01em] ${className}`}
    >
      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#e6f1e3] px-2.5 py-1 text-xs leading-tight font-semibold tracking-[0.01em] whitespace-nowrap text-[#2c5e2b]">
        <span aria-hidden="true" className="bg-success h-1.5 w-1.5 shrink-0 rounded-full" />
        {t("delivery.inStock")}
      </span>
      <span>
        <span className="md:hidden">{t("delivery.shortPrefix")}</span>
        <span className="max-md:hidden">{t("delivery.prefix")}</span>{" "}
        <span className="text-ink font-medium tabular-nums">{deliveryWindow}</span>
      </span>
    </p>
  );
}
