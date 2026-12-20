/** Regional inferences require complete fresh rosters for every configured probe country. */
import { env } from "../../lib/env";
import { parseRegionList } from "../../lib/geo";
import { listShopifyProducts } from "../shopify/catalog";
import { CatalogUnavailableError } from "../shopify/storefront";
import { createShortTtlCache } from "../shopify/ttl-cache";

const visibilityCache = createShortTtlCache<VisibilityIndex>(120_000);

export const DEFAULT_REGIONS = [
  "US",
  "CA",
  "GB",
  "AU",
  "NZ",
  "SG",
  "MY",
  "TH",
  "HK",
  "CN",
  "TW",
  "JP",
  "KR",
  "MO",
  "ID",
  "PH",
  "VN",
  "IN",
  "AE",
  "DE",
  "FR",
  "ES",
  "IT",
  "NL",
  "SE",
  "CH",
  "BR",
  "MX",
  "ZA",
  "SA",
] as const;

export const DEFAULT_TARGET_MARKETS = ["US", "GB", "SG", "HK"] as const;

export function targetMarkets(): string[] {
  return parseRegionList(env.SHOPIFY_TARGET_MARKETS, DEFAULT_TARGET_MARKETS);
}

export function regionCodes(): string[] {
  return parseRegionList(env.SHOPIFY_REGIONS, DEFAULT_REGIONS);
}

export interface RegionalItem {
  handle: string;
  countries: string[];
}

export interface VisibilityIndex {
  byHandle: Map<string, Set<string>>;
  probed: string[];
  byCountry: Map<string, string[]>;
}

export async function getVisibilityIndex(countries: string[]): Promise<VisibilityIndex> {
  const results = await Promise.all(
    countries.map(async (c) => {
      try {
        // Only ordered handles belong in the TTL cache. Home cards use live product data.
        const handles = (await listShopifyProducts(fetch, c)).map((item) => item.handle);
        return [c, handles] as const;
      } catch {
        return [c, null] as const;
      }
    }),
  );

  const byHandle = new Map<string, Set<string>>();
  const byCountry = new Map<string, string[]>();
  const probed: string[] = [];
  for (const [country, handles] of results) {
    if (!handles) continue;
    probed.push(country);
    byCountry.set(country, handles);
    for (const handle of handles) {
      const set = byHandle.get(handle) ?? new Set<string>();
      set.add(country);
      byHandle.set(handle, set);
    }
  }
  return { byHandle, probed, byCountry };
}

export async function getRegionalProducts(
  country: string,
  options: { requireComplete?: boolean } = {},
): Promise<RegionalItem[]> {
  const codes = regionCodes();
  const cc = country.trim().toUpperCase();
  if (!targetMarkets().includes(cc)) return [];

  const scope = codes;
  const scopeKey = [...scope].sort().join(",");

  const index = await visibilityCache
    .get(scopeKey, async () => {
      const fresh = await getVisibilityIndex(scope);
      // Never cache an incomplete probe — requireComplete callers must fail closed.
      if (fresh.probed.length !== scope.length) {
        throw new CatalogUnavailableError();
      }
      return fresh;
    })
    .catch(async (error) => {
      if (options.requireComplete) throw error;
      return getVisibilityIndex(scope);
    });

  const { byHandle, probed, byCountry } = index;
  if (probed.length < 2 || probed.length !== scope.length || !scope.includes(cc)) {
    if (options.requireComplete) throw new CatalogUnavailableError();
    return [];
  }

  return (byCountry.get(cc) ?? [])
    .map((handle) => {
      const seen = byHandle.get(handle);
      if (!seen || seen.size === 0) return null;
      if (seen.size >= probed.length) return null;
      return { handle, countries: [...seen].sort() };
    })
    .filter((x): x is RegionalItem => x !== null);
}
