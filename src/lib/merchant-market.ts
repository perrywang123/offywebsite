export const MERCHANT_COUNTRIES = ["US", "CA", "GB", "AU", "NZ", "SG", "MY", "TH", "HK"] as const;
export type MerchantCountry = (typeof MERCHANT_COUNTRIES)[number];

export function merchantCountry(value: unknown): MerchantCountry | undefined {
  if (typeof value !== "string") return;
  const country = value.toUpperCase();
  return MERCHANT_COUNTRIES.find((cc) => cc === country);
}

/** A manual destination change must exit this one-off offer, preserving campaign parameters. */
export function withoutOfferCountry(href: string) {
  const url = new URL(href);
  if (
    !/^\/(?:[a-z]{2}\/)?products\/[^/]+\/?$/.test(url.pathname) ||
    !url.searchParams.has("country")
  )
    return href;
  url.searchParams.delete("country");
  return url.href;
}
