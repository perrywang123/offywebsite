import { cache } from "react";
import type { Product, ProductSeries, Series, SeriesSlug } from "../../lib/catalog/types";
import {
  coreSeriesSlugs,
  MERCH_SERIES_SLUG,
  seriesList,
  seriesMap,
} from "../../lib/catalog/series";
import {
  fetchShopifyCollectionProducts,
  fetchShopifyCollections,
  fetchShopifyProductsOutsideCollections,
  type ShopifyCollectionProductItem,
} from "../shopify/catalog";
import { fetchProductData } from "../shopify/products";
import { CatalogUnavailableError, ShopifyCollectionNotFoundError } from "../shopify/storefront";

const seriesHandles = seriesList.map((series) => series.shopifyHandle);
export type LiveProductInput = Pick<
  ShopifyCollectionProductItem,
  "handle" | "title" | "priceCents" | "currency" | "image" | "available"
> &
  Partial<ShopifyCollectionProductItem> & { images?: string[] };
export function toLiveProduct(
  item: LiveProductInput,
  series: ProductSeries,
  sortOrder: number,
): Product {
  if (
    !item.title ||
    !Number.isSafeInteger(item.priceCents) ||
    item.priceCents < 0 ||
    !/^[A-Z]{3}$/.test(item.currency) ||
    typeof item.available !== "boolean"
  )
    throw new CatalogUnavailableError();
  const { releaseAt, purchaseStatus } = item;
  const onHold = purchaseStatus?.kind === "on-hold";
  const reachedRelease = typeof releaseAt === "string" && Date.parse(releaseAt) <= Date.now();
  const upcoming = !onHold && releaseAt !== undefined && (!reachedRelease || !item.available);
  const isAvailable = item.available && !upcoming && !onHold;
  return {
    code: item.handle,
    slug: item.handle,
    series,
    name: { en: item.title, zh: item.title },
    description: { en: "", zh: "" },
    priceCents: item.priceCents,
    currency: item.currency,
    dimensions: null,
    images: item.images ?? (item.image ? [item.image] : []),
    emotionTags: { en: [], zh: [] },
    featured: false,
    isAvailable,
    isUpcoming: upcoming,
    ...(purchaseStatus && (onHold || isAvailable) ? { purchaseStatus } : {}),
    ...(upcoming ? { releaseAt } : {}),
    ...(item.maxQuantityPerOrder === undefined
      ? {}
      : { maxQuantityPerOrder: item.maxQuantityPerOrder }),
    isQuoteOnly: false,
    sortOrder,
    shopifyHandle: item.handle,
    ...(item.productId ? { shopifyProductId: item.productId } : {}),
    ...(item.displayOnly ? { displayOnly: true } : {}),
    shopifyVariantId: item.variantId ?? undefined,
    skuCode: item.sku ?? undefined,
  };
}
// React cache deduplicates within a server render only, never across requests or markets.
export const getLiveSeriesList = cache(async (): Promise<Series[]> => {
  const remote = await fetchShopifyCollections();
  return seriesList.flatMap((config) => {
    const collection = remote.find((c) => c.handle === config.shopifyHandle);
    if (!collection) return [];
    const description = collection.description.trim();
    return [
      {
        slug: config.slug,
        name: { en: collection.title, zh: collection.title },
        tagline: config.tagline ?? { en: description, zh: description },
        heroImage: config.heroImage ?? collection.image?.url ?? "/assets/hero/hero-brand.jpg",
        ...(collection.seo ? { seo: collection.seo } : {}),
      },
    ];
  });
});
const collectionItems = cache((slug: SeriesSlug, country: string) =>
  fetchShopifyCollectionProducts(seriesMap[slug].shopifyHandle, country),
);
export const getLiveMerchProducts = cache(async (country: string): Promise<Product[]> =>
  (await fetchShopifyProductsOutsideCollections(seriesHandles, country)).map((item, i) =>
    toLiveProduct(item, MERCH_SERIES_SLUG, i * 10),
  ),
);
export const getLiveProductsBySeries = cache(
  async (slug: ProductSeries, country: string): Promise<Product[]> =>
    slug === MERCH_SERIES_SLUG
      ? getLiveMerchProducts(country)
      : (await collectionItems(slug, country)).map((item, i) => toLiveProduct(item, slug, i * 10)),
);
export const getLiveProducts = cache(async (country: string): Promise<Product[]> => {
  const groups = await Promise.all([
    ...seriesList.map(({ slug, seasonal }) => {
      const products = getLiveProductsBySeries(slug, country);
      if (!seasonal) return products;
      return products.catch((error: unknown) => {
        if (error instanceof ShopifyCollectionNotFoundError) return [];
        throw error;
      });
    }),
    getLiveMerchProducts(country),
  ]);
  const products = new Map<string, Product>();
  for (const product of groups.flat()) {
    if (!products.has(product.code)) products.set(product.code, product);
  }
  return [...products.values()];
});
export const getLiveNewLooksProducts = cache(
  async (
    country: string,
    perSeries = 2,
    excludedHandles: readonly string[] = [],
  ): Promise<Product[]> => {
    const excluded = new Set(excludedHandles);
    const groups = await Promise.all(
      coreSeriesSlugs.map(async (slug) =>
        (await collectionItems(slug, country))
          .filter((i) => i.available && !excluded.has(i.handle))
          .sort(
            (a, b) =>
              (b.createdAt ? Date.parse(b.createdAt) : 0) -
              (a.createdAt ? Date.parse(a.createdAt) : 0),
          )
          .map((item, i) => toLiveProduct(item, slug, i * 10))
          .filter((product) => product.isAvailable)
          .slice(0, perSeries),
      ),
    );
    return [...new Map(groups.flat().map((p) => [p.code, p])).values()];
  },
);
export const getLiveProductByCode = cache(
  async (code: string, country: string): Promise<Product | undefined> => {
    const data = await fetchProductData(code, fetch, country);
    if (data === null) return undefined;
    const series =
      seriesList.find((s) => data.collectionHandles.includes(s.shopifyHandle))?.slug ??
      MERCH_SERIES_SLUG;
    return {
      ...toLiveProduct({ ...data, handle: code, image: null }, series, 0),
      shopifyProductId: data.productId,
      ...(data.collectionIds ? { shopifyCollectionIds: data.collectionIds } : {}),
      ...(data.toteGift ? { toteGift: data.toteGift } : {}),
      ...(data.estimatedDelivery ? { estimatedDelivery: data.estimatedDelivery } : {}),
      description: { en: data.description, zh: data.description },
      descriptionBlocks: { en: data.descriptionBlocks, zh: data.descriptionBlocks },
      ...(data.seo ? { seo: data.seo } : {}),
    };
  },
);
