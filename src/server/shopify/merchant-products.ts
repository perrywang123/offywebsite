import { z } from "zod";
import type { MerchantCountry } from "../../lib/merchant-market";
import { connection } from "./catalog";
import { productNodeSchema } from "./products";
import { releaseFields } from "./product-release";
import { purchaseStatusFields } from "./product-purchase-status";
import { CatalogUnavailableError, validated } from "./storefront";

// Explicit null means unset. Missing availability fields must never be treated as a sale.
const field = z.object({ type: z.string(), value: z.string() }).nullable();
const merchantNode = productNodeSchema.extend({
  handle: z.string().min(1),
  description: z.string(),
  descriptionHtml: z.string(),
  displayOnly: field,
  comingSoon: field,
  releaseDate: field,
  productStatus: field,
  expectedShipDate: field,
  mpn: z.object({ value: z.string() }).nullable(),
  variants: z.object({
    nodes: z.array(
      productNodeSchema.shape.variants.shape.nodes.element.extend({
        barcode: z.string().nullable(),
      }),
    ),
  }),
});
export type MerchantNode = z.infer<typeof merchantNode>;
const pageSchema = z.object({
  localization: z.object({
    country: z.object({
      isoCode: z.string(),
      currency: z.object({ isoCode: z.string().regex(/^[A-Z]{3}$/) }),
    }),
  }),
  products: z.unknown(),
});

/** Use the PDP's first variant and collection membership. No per-product requests or cached offers. */
export async function merchantProducts(country: MerchantCountry) {
  let currency: string | undefined = country === "US" ? "USD" : undefined;
  const products = await connection(
    merchantNode,
    "merchant:" + country,
    `
  query MerchantProducts($after:String) @inContext(country: ${country}, language: EN) {
    localization { country { isoCode currency { isoCode } } }
    products(first:40,after:$after,sortKey:ID) {
      nodes {
        id handle tags title description descriptionHtml availableForSale seo { title description }
        ${releaseFields}
        ${purchaseStatusFields}
        displayOnly: metafield(namespace:"custom",key:"display_only"){ type value }
        mpn: metafield(namespace:"custom",key:"mpn"){ value }
        images(first:10){ nodes { url altText } }
        variants(first:1){ nodes { id sku barcode availableForSale price { amount currencyCode } } }
        collections(first:25){ nodes { handle id } pageInfo { hasNextPage endCursor } }
      }
      pageInfo { hasNextPage endCursor }
    }
  }`,
    {},
    (raw) => {
      const page = validated(pageSchema, raw);
      const market = page.localization.country;
      currency ??= market.currency.isoCode;
      if (market.isoCode !== country || market.currency.isoCode !== currency)
        throw new CatalogUnavailableError();
      return page.products;
    },
    fetch,
  );
  const handles = new Set<string>();
  for (const p of products) {
    if (handles.has(p.handle) || p.variants.nodes.some((v) => v.price.currencyCode !== currency))
      throw new CatalogUnavailableError();
    handles.add(p.handle);
  }
  return products;
}
