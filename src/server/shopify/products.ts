import { z } from "zod";
import type { Product, SearchSeo } from "../../lib/catalog/types";
import type { ProductPurchaseStatus } from "../../lib/catalog/purchase-status";
import { SHOPIFY_VARIANT_ID, TOTE_GIFT_CODE, type ToteGiftStyles } from "../../lib/tote-gift";
import { SWAN_QUEEN_GIFT_CODE } from "../../lib/order-gifts";
import { parseDescriptionHtml, type DescriptionBlock } from "../../lib/description-html";
import { readReleaseDate, releaseFields, releaseShape } from "./product-release";
import { readPurchaseLimit } from "./product-purchase-limit";
import {
  readPurchaseStatus,
  purchaseStatusFields,
  purchaseStatusShape,
} from "./product-purchase-status";
import { deliveryFields, deliveryShape, readEstimatedDelivery } from "./product-delivery";
import {
  membershipSchema,
  money,
  moneySchema,
  normalizeCountry,
  pageInfoSchema,
  CatalogUnavailableError,
  storefrontRequest,
  validated,
} from "./storefront";

export interface ShopifyProductData {
  shopifyView?: Product["shopifyView"];
  seo?: SearchSeo;
  productId: string;
  title: string;
  description: string;
  descriptionBlocks: DescriptionBlock[];
  images: string[];
  imageAlts?: (string | null)[];
  updatedAt?: string;
  priceCents: number;
  currency: string;
  variantId: string | null;
  available: boolean;
  purchaseStatus?: ProductPurchaseStatus;
  estimatedDelivery?: string;
  releaseAt?: string | null;
  maxQuantityPerOrder?: 1;
  collectionHandles: string[];
  collectionIds?: string[];
  toteGift?: ToteGiftStyles;
  sku: string | null;
}
const productSchema = z.object({
  product: z
    .object({
      ...releaseShape,
      ...purchaseStatusShape,
      ...deliveryShape,
      id: z.string().min(1),
      tags: z.array(z.string()),
      title: z.string().min(1),
      vendor: z.string().trim().optional().catch(undefined),
      seo: z.object({ title: z.string().nullish(), description: z.string().nullish() }).nullish(),
      description: z.string().optional(),
      descriptionHtml: z.string().optional(),
      updatedAt: z.string().datetime().nullable().optional(),
      availableForSale: z.boolean(),
      images: z.object({
        nodes: z.array(
          z.object({ url: z.string().url(), altText: z.string().nullable().optional() }),
        ),
      }),
      options: z
        .array(z.object({ name: z.string(), values: z.array(z.string().min(1)) }))
        .optional(),
      variants: z.object({
        nodes: z
          .array(
            z.object({
              id: z.string().min(1),
              title: z.string().trim().optional().catch(undefined),
              availableForSale: z.boolean(),
              sku: z.string().nullable().optional(),
              price: moneySchema,
              selectedOptions: z
                .array(z.object({ name: z.string(), value: z.string() }))
                .optional(),
              image: z.object({ url: z.string().url() }).nullish(),
              currentlyNotInStock: z.boolean().optional(),
            }),
          )
          .min(1),
        pageInfo: pageInfoSchema.optional(),
      }),
      collections: membershipSchema,
    })
    .nullable(),
});

export const productNodeSchema = productSchema.shape.product.unwrap();

function toteStyles(p: z.infer<typeof productNodeSchema>): ToteGiftStyles {
  const option = p.options?.[0];
  if (
    p.options?.length !== 1 ||
    option?.name !== "Style" ||
    p.variants.pageInfo?.hasNextPage !== false ||
    option.values.length !== p.variants.nodes.length ||
    new Set(option.values).size !== option.values.length
  )
    throw new CatalogUnavailableError();

  const variants = new Map(
    p.variants.nodes.map((variant) => {
      const selection = variant.selectedOptions?.[0];
      if (
        variant.selectedOptions?.length !== 1 ||
        selection?.name !== option.name ||
        variant.currentlyNotInStock === undefined ||
        variant.image === undefined ||
        !SHOPIFY_VARIANT_ID.test(variant.id)
      )
        throw new CatalogUnavailableError();
      return [selection.value, variant];
    }),
  );
  if (new Set(p.variants.nodes.map(({ id }) => id)).size !== option.values.length)
    throw new CatalogUnavailableError();

  return {
    optionName: option.name,
    styles: option.values.map((name) => {
      const variant = variants.get(name);
      if (!variant) throw new CatalogUnavailableError();
      return {
        id: variant.id,
        name,
        image: variant.image?.url ?? null,
        available: p.availableForSale && variant.availableForSale && !variant.currentlyNotInStock,
        ...money(variant.price),
      };
    }),
  };
}

/** null means a confirmed absence. Every transport, GraphQL or shape error throws. */
export async function fetchProductData(
  handle: string,
  fetchImpl: typeof fetch = fetch,
  country = normalizeCountry(),
): Promise<ShopifyProductData | null> {
  const cc = normalizeCountry(country);
  const isToteGift = handle === TOTE_GIFT_CODE;
  const isSwanGift = handle === SWAN_QUEEN_GIFT_CODE;
  const data = validated(
    productSchema,
    await storefrontRequest(
      `product:${encodeURIComponent(handle)}:${cc}`,
      `
    query ProductEnrich($handle:String!) @inContext(country: ${cc}) {
      product(handle:$handle) {
        id tags title vendor description descriptionHtml updatedAt availableForSale seo { title description }
        ${releaseFields}
        ${purchaseStatusFields}
        ${deliveryFields}
        images(first:10) { nodes { url altText } }
        ${isToteGift ? "options { name values }" : ""}
        variants(first:${isToteGift ? 100 : 1}) {
          nodes { id sku title availableForSale price { amount currencyCode }
            ${isToteGift ? "selectedOptions { name value } image { url }" : ""}
            ${isToteGift || isSwanGift ? "currentlyNotInStock" : ""}
          }
          ${isToteGift ? "pageInfo { hasNextPage endCursor }" : ""}
        }
        collections(first:25) { nodes { handle id } pageInfo { hasNextPage endCursor } }
      }
    }`,
      { handle },
      fetchImpl,
    ),
  );
  const p = data.product;
  if (p === null) return null;
  return mapShopifyProduct(p, handle);
}

export function mapShopifyProduct(
  p: z.infer<typeof productNodeSchema>,
  handle: string,
): ShopifyProductData {
  const isToteGift = handle === TOTE_GIFT_CODE;
  const isSwanGift = handle === SWAN_QUEEN_GIFT_CODE;
  const variant = p.variants.nodes[0];
  const releaseAt = readReleaseDate(p);
  const maxQuantityPerOrder = readPurchaseLimit(p.tags);
  const purchaseStatus = readPurchaseStatus(p);
  const estimatedDelivery = readEstimatedDelivery(p);
  const toteGift = isToteGift ? toteStyles(p) : undefined;
  const collectionIds = p.collections.nodes.flatMap(({ id }) => (id ? [id] : []));
  const hasImageAlts = p.images.nodes.some((n) => n.altText !== undefined);
  // Use the exact Storefront amount for analytics, including zero-decimal markets.
  // Incomplete optional metadata must never make a valid product unavailable.
  const shopifyView: Product["shopifyView"] =
    !isToteGift &&
    !isSwanGift &&
    p.vendor &&
    variant.title &&
    /^gid:\/\/shopify\/Product\/\d+$/.test(p.id) &&
    SHOPIFY_VARIANT_ID.test(variant.id)
      ? {
          id: p.id,
          title: p.title,
          vendor: p.vendor,
          variantId: variant.id,
          variantTitle: variant.title,
          quantity: 1,
          price: variant.price as NonNullable<Product["shopifyView"]>["price"],
          sku: variant.sku ?? null,
        }
      : undefined;
  return {
    ...(shopifyView ? { shopifyView } : {}),
    ...(releaseAt === undefined ? {} : { releaseAt }),
    ...(purchaseStatus ? { purchaseStatus } : {}),
    ...(estimatedDelivery ? { estimatedDelivery } : {}),
    ...(maxQuantityPerOrder === undefined ? {} : { maxQuantityPerOrder }),
    ...(p.seo ? { seo: p.seo } : {}),
    ...(toteGift ? { toteGift } : {}),
    ...(collectionIds.length ? { collectionIds } : {}),
    ...(p.updatedAt ? { updatedAt: p.updatedAt } : {}),
    ...(hasImageAlts ? { imageAlts: p.images.nodes.map((n) => n.altText ?? null) } : {}),
    productId: p.id,
    title: p.title,
    description: p.description ?? "",
    descriptionBlocks: parseDescriptionHtml(p.descriptionHtml ?? ""),
    images: p.images.nodes.map((n) => n.url),
    ...money(variant.price),
    variantId: variant.id,
    available: toteGift
      ? toteGift.styles.some((style) => style.available)
      : p.availableForSale &&
        variant.availableForSale &&
        (!isSwanGift || !variant.currentlyNotInStock),
    collectionHandles: p.collections.nodes.map((n) => n.handle),
    sku: variant.sku || null,
  };
}
