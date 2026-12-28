import type { ProductPayload } from "@shopify/hydrogen";
import type { DescriptionBlock } from "../description-html";
import type { ToteGiftStyles } from "../tote-gift";
import type { ProductPurchaseStatus } from "./purchase-status";

export type SeriesSlug =
  "princess-lady" | "outdoor-sporty" | "playful-life" | "limited-christmas-edition";

/**
 * 哨兵系列值:商家在 Shopify 后台发布的、**不属于任何系列 Collection** 的商品
 * (贴纸、帆布包这类非公仔周边)。定义见 `lib/catalog/series.ts` 的
 * `MERCH_SERIES_SLUG`(两处必须一致,`series.test.ts` 有断言钉住)。
 *
 * 它不是真实系列:没有 /collections/merch 页面,也不进系列导航与 sitemap;
 * 只需要一个展示名,并让"未知归属"的商品不再被硬塞进公主系列。
 */
export type MerchSeriesSlug = "merch";

/** A registered doll series or the merch group. */
export type ProductSeries = SeriesSlug | MerchSeriesSlug;

export interface LocalizedString {
  en: string;
  zh: string;
}

export interface LocalizedDescriptionBlocks {
  en: DescriptionBlock[];
  zh: DescriptionBlock[];
}

export interface LocalizedStringList {
  en: string[];
  zh: string[];
}

export interface Dimensions {
  heightCm: number;
  lengthCm: number;
  headCm: number;
  armCm: number;
  legCm: number;
}

/** Search-only fields from Shopify. They never replace visible commercial facts. */
export interface SearchSeo {
  title?: string | null;
  description?: string | null;
}

export interface Product {
  seo?: SearchSeo;
  code: string;
  slug: string;
  /** 归属系列;`"merch"` = 不属于任何系列 Collection 的周边(贴纸/帆布包等)。 */
  series: ProductSeries;
  name: LocalizedString;
  description: LocalizedString;
  /** Structured description paragraphs from Shopify descriptionHtml (bold lead preserved). */
  descriptionBlocks?: LocalizedDescriptionBlocks;
  /** Price in minor units of `currency` (integer cents) — never floating point. */
  priceCents: number;

  currency: string;
  dimensions: Dimensions | null;
  images: string[];
  /** Optional per-image Shopify altText aligned with `images`. */
  imageAlts?: (string | null)[];
  /** Optional ISO timestamp from Shopify `Product.updatedAt` for sitemap lastmod. */
  updatedAt?: string;
  emotionTags: LocalizedStringList;
  featured: boolean;
  isAvailable: boolean;
  /** Current storefront presentation of the merchant's Shopify purchase status. */
  purchaseStatus?: ProductPurchaseStatus;
  /** Merchant-configured estimated delivery window from Shopify custom.estimated_delivery. */
  estimatedDelivery?: string;
  isUpcoming: boolean;
  /** Planned release for a product with an active purchase gate. Null means unannounced. */
  releaseAt?: string | null;
  /** Merchant-configured maximum per order, from the Shopify product tag. */
  maxQuantityPerOrder?: 1;
  isQuoteOnly: boolean;
  sortOrder: number;
  /** Optional badge rendered on the card, e.g. "区域限定" (regional exclusive). */
  badge?: string;
  shopifyProductId?: string;
  /** Optional, current-market PDP view. Never used for pricing or checkout. */
  shopifyView?: ProductPayload;
  displayOnly?: boolean;
  shopifyCollectionIds?: string[];
  toteGift?: ToteGiftStyles;
  /** Shopify Storefront variant GID for hosted checkout, e.g. "gid://shopify/ProductVariant/123". */
  shopifyVariantId?: string;

  shopifyHandle?: string;

  skuCode?: string;
}

export interface Series {
  seo?: SearchSeo;
  slug: string;
  /** Stable Shopify identity for display settings. Product classification remains independent. */
  shopifyCollectionId?: string;
  shopifyHandle?: string;
  hidden?: boolean;
  name: LocalizedString;
  tagline: LocalizedString;
  /** Editorial hero or the current Shopify collection cover. */
  heroImage: string;
}
