import { z } from "zod";
import { env, shopifyOrigin } from "../../lib/env";

type CatalogFailure =
  | "config"
  | "network"
  | "timeout"
  | "http_5xx"
  | "retry_after"
  | "throttled"
  | "http"
  | "graphql"
  | "invalid"
  | "missing";

export class CatalogUnavailableError extends Error {
  constructor(readonly reason: CatalogFailure = "invalid") {
    super("catalog_unavailable");
    this.name = "CatalogUnavailableError";
  }
}

export class ShopifyCollectionNotFoundError extends CatalogUnavailableError {
  constructor() {
    super("missing");
    this.name = "ShopifyCollectionNotFoundError";
  }
}

export function normalizeCountry(country = env.SHOPIFY_MARKET_COUNTRY): string {
  const cc = country.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(cc) ? cc : "US";
}

/** No persistent data cache: an outage must never serve a previous product or price. */
export async function storefrontRequest(
  key: string,
  query: string,
  variables: Record<string, unknown>,
  fetchImpl: typeof fetch,
  timeoutMs = 5000,
): Promise<unknown> {
  let reading = false;
  try {
    if (fetchImpl === fetch && (!env.SHOPIFY_STORE_DOMAIN || !env.SHOPIFY_STOREFRONT_TOKEN)) {
      throw new CatalogUnavailableError("config");
    }
    reading = true;
    const res = await fetchImpl(
      `${shopifyOrigin()}/api/${env.SHOPIFY_API_VERSION}/graphql.json?ck=${key}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Storefront-Access-Token": env.SHOPIFY_STOREFRONT_TOKEN ?? "",
        },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (!res.ok) {
      if (res.status === 429) throw new CatalogUnavailableError("throttled");
      if (res.headers?.has("retry-after")) throw new CatalogUnavailableError("retry_after");
      if ([500, 502, 503, 504].includes(res.status)) throw new CatalogUnavailableError("http_5xx");
      throw new CatalogUnavailableError("http");
    }
    const body: unknown = await res.json();
    reading = false;
    const envelope = z
      .object({ data: z.unknown().optional(), errors: z.array(z.unknown()).optional() })
      .parse(body);
    if (envelope.errors?.length) throw new CatalogUnavailableError("graphql");
    if (!envelope.data) throw new CatalogUnavailableError();
    return envelope.data;
  } catch (error) {
    if (error instanceof CatalogUnavailableError) throw error;
    if (reading && error instanceof Error && error.name === "TimeoutError")
      throw new CatalogUnavailableError("timeout");
    if (reading && error instanceof TypeError) throw new CatalogUnavailableError("network");
    throw new CatalogUnavailableError();
  }
}

export const moneySchema = z.object({
  amount: z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .refine((v) => Number.isSafeInteger(Math.round(Number(v) * 100))),
  currencyCode: z.string().regex(/^[A-Z]{3}$/),
});
export function money(value: z.infer<typeof moneySchema>) {
  return { priceCents: Math.round(Number(value.amount) * 100), currency: value.currencyCode };
}
export const pageInfoSchema = z.object({
  hasNextPage: z.boolean(),
  endCursor: z.string().nullable(),
});
export const membershipSchema = z
  .object({
    nodes: z.array(z.object({ handle: z.string().min(1), id: z.string().optional() })),
    pageInfo: pageInfoSchema,
  })
  .refine((c) => !c.pageInfo?.hasNextPage, "incomplete collection membership");
export function validated<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    if (env.NODE_ENV === "development")
      console.warn(
        "Invalid Shopify response fields",
        result.error.issues.map((i) => i.path.join(".")),
      );
    throw new CatalogUnavailableError();
  }
  return result.data;
}
