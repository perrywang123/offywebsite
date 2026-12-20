/** Public estimates from dispatch. Never compute a cart charge or a dispatch deadline here. */
export const transitRegions = [
  { label: "Mainland China & Hong Kong", detail: "", countries: ["CN", "HK"], min: 3, max: 7 },
  {
    label: "Southeast Asia",
    detail: " (Singapore, Malaysia and Thailand)",
    countries: ["SG", "MY", "TH"],
    min: 4,
    max: 10,
  },
  {
    label: "Europe",
    detail: " (including the UK)",
    countries: [
      "GB",
      "AT",
      "BE",
      "BG",
      "HR",
      "CY",
      "CZ",
      "DK",
      "EE",
      "FI",
      "FR",
      "DE",
      "GR",
      "HU",
      "IE",
      "IT",
      "LV",
      "LT",
      "LU",
      "MT",
      "NL",
      "PL",
      "PT",
      "RO",
      "SK",
      "SI",
      "ES",
      "SE",
      "CH",
      "NO",
      "IS",
      "LI",
    ],
    min: 10,
    max: 20,
  },
  {
    label: "North America",
    detail: " (United States and Canada)",
    countries: ["US", "CA"],
    min: 10,
    max: 20,
  },
  {
    label: "Oceania",
    detail: " (Australia and New Zealand)",
    countries: ["AU", "NZ"],
    min: 8,
    max: 18,
  },
];

export function transitWindow(region: (typeof transitRegions)[number]) {
  return region.min + "–" + region.max + " business days";
}

export function transitFor(country: string) {
  return transitRegions.find((region) => region.countries.includes(country.toUpperCase()));
}

export function deliveryForDestination(estimate: string | undefined, country: string) {
  if (estimate?.toLowerCase() !== "10–15 calendar days") return estimate;
  const region = transitFor(country);
  return region ? transitWindow(region) + " after dispatch" : undefined;
}
