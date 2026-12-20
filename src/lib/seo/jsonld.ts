import {
  MERCHANT_COUNTRIES as PUBLISHED_SHIPPING_COUNTRIES,
  type MerchantCountry,
} from "@/lib/merchant-market";
import type { Product } from "@/lib/catalog/types";
import type { FaqBlock, FaqPart } from "@/lib/faq";
import { faqParts } from "@/lib/faq";
import { publicPath } from "@/i18n/routing";
import { cleanProductDescriptionText } from "./metadata";

/**
 * Schema.org JSON-LD 构造器(纯函数,无 DOM、无请求)。
 *
 * 页面只负责把数据传进来,自己不长 JSON 字面量:
 *  · 这里集中处理**绝对 URL**(canonical 用 publicPath,SITE_URL 来自 env);
 *  · `offers.price` / `priceCurrency` 一律取渲染该页时的 `product.currency` ——
 *    全站按访客市场定价(US→USD、GB→GBP、HK→HKD…),Google 要求结构化数据里的
 *    价格与用户实际看到的一致,写死 USD 会在非美国市场造成价格不符。
 *  · 输出由 [`JsonLd`](../../components/seo/JsonLd.tsx) 转义后放进 `<script>`。
 */

export const BRAND_NAME = "is.offy";
export const ORGANIZATION_LEGAL_NAME = "Whimcore Cultural Creative Co., Limited";
export const ORGANIZATION_SUPPORT_EMAIL = "contact@whimcoreofficial.com";

/** 站点真实存在的品牌 logo(`Header` 也在用同一张图)。 */
export const ORGANIZATION_LOGO_PATH = "/assets/brand/is-offy-logo.png";

/** 品牌官方社交账号(与政策页 `/policies/contact` 里的 Instagram 链接同一地址)。 */
export const ORGANIZATION_SAME_AS = ["https://www.instagram.com/is.offy"] as const;

/** JSON-LD 顶层对象:必须有 @context / @type,其余字段按类型而定。 */
export interface JsonLdObject {
  "@context": "https://schema.org";
  "@type": string;
  [key: string]: unknown;
}

export interface BreadcrumbEntry {
  name: string;
  /** 站点内部路径(以 `/` 开头)或已经是绝对 URL。 */
  path: string;
}

export interface ProductJsonLdOptions {
  product: Product;
  locale: string;
  siteUrl: string;
  country?: string;
  offerCountry?: MerchantCountry;
  /** Verified in-stock delivery window (e.g. "10–15 calendar days") when shown on the PDP. */
  estimatedDelivery?: string;
}

export interface CollectionPageJsonLdOptions {
  name: string;
  description: string;
  path: string;
  products: readonly Pick<Product, "code" | "name" | "images">[];
  locale: string;
  siteUrl: string;
}

/** 去掉末尾斜杠,避免 `https://isoffy.com//products` 这类双斜杠。 */
function siteOrigin(siteUrl: string): string {
  return siteUrl.replace(/\/+$/, "");
}

/**
 * 把站内路径变成绝对 URL;已经是 `https://` 的 CDN 图片原样保留。
 *
 * 基线以站点根结尾,这样相对路径不会把最后一段当成目录吃掉。
 */
export function absoluteUrl(siteUrl: string, pathOrUrl: string): string {
  return new URL(pathOrUrl, `${siteOrigin(siteUrl)}/`).toString();
}

function localizedProductName(product: Product, locale: string): string {
  const name = locale === "zh" ? product.name.zh || product.name.en : product.name.en;
  return name || product.code;
}

function parseDeliveryDayRange(window?: string): { min: number; max: number } | undefined {
  if (!window) return undefined;
  const match =
    /(\d{1,3})\s*[-–—]\s*(\d{1,3})\s+(?:(?:calendar|business|working)\s+)?days?\b/i.exec(window);
  if (!match) return undefined;
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) return undefined;
  return { min, max };
}

/**
 * 商品详情页的 Product + Offer。
 *
 * - `image`:该商品**全部**图片,绝对 URL(本地 `/assets/...` 补站点域名,
 *   Shopify CDN 原样)。
 * - `sku`:商家在 Shopify 后台维护的 variant SKU(`product.skuCode`),没有则
 *   整个字段省略 —— 不拿路由用的 handle 冒充 SKU。
 * - `availability`:实时上下架 / 预购(`BackOrder` + `availabilityStarts`) / 售罄(`OutOfStock`)。
 * - `shippingDetails` & `hasMerchantReturnPolicy`:仅在正价付费商品输出已公开核验的
 *   适用地区运费（美国按订单金额计费，交由 GMC 账户处理）、真实时效（如有）与官方退换政策链接。
 */
export function productJsonLd({
  product,
  locale,
  siteUrl,
  estimatedDelivery,
  country,
  offerCountry,
}: ProductJsonLdOptions): JsonLdObject {
  const url = absoluteUrl(siteUrl, publicPath(locale, `/products/${product.code}`));
  const name = localizedProductName(product, locale);
  const sku = product.skuCode?.trim();
  const restocking =
    product.isAvailable && product.purchaseStatus?.kind === "restocking"
      ? product.purchaseStatus
      : undefined;
  const availability = !product.isAvailable
    ? "https://schema.org/OutOfStock"
    : restocking
      ? "https://schema.org/BackOrder"
      : "https://schema.org/InStock";

  const isPaidOrdinaryOffer = product.priceCents > 0 && !product.isQuoteOnly;
  const dayRange = !restocking ? parseDeliveryDayRange(estimatedDelivery) : undefined;
  const shippingDetails =
    isPaidOrdinaryOffer && country !== "US"
      ? {
          "@type": "OfferShippingDetails",
          shippingRate: {
            "@type": "MonetaryAmount",
            value: "15.00",
            currency: "USD",
          },
          shippingDestination: {
            "@type": "DefinedRegion",
            addressCountry: PUBLISHED_SHIPPING_COUNTRIES.filter((cc) => cc !== "US"),
          },
          ...(dayRange
            ? {
                deliveryTime: {
                  "@type": "ShippingDeliveryTime",
                  handlingTime: {
                    "@type": "QuantitativeValue",
                    minValue: 1,
                    maxValue: 3,
                    unitCode: "DAY",
                  },
                  transitTime: {
                    "@type": "QuantitativeValue",
                    minValue: Math.max(1, dayRange.min - 3),
                    maxValue: Math.max(dayRange.min, dayRange.max - 1),
                    unitCode: "DAY",
                  },
                },
              }
            : {}),
        }
      : undefined;

  const returnPolicy = isPaidOrdinaryOffer
    ? {
        "@type": "MerchantReturnPolicy",
        applicableCountry: [...PUBLISHED_SHIPPING_COUNTRIES],
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
        merchantReturnLink: absoluteUrl(siteUrl, publicPath(locale, "/policies/returns")),
      }
    : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    url,
    name,
    image: product.images
      .filter((image) => image.trim() !== "")
      .map((image) => absoluteUrl(siteUrl, image)),
    description: cleanProductDescriptionText(product, locale, "\n"),
    ...(sku ? { sku } : {}),
    brand: { "@type": "Brand", name: BRAND_NAME },
    offers: {
      "@type": "Offer",
      url: offerCountry ? url + "?country=" + offerCountry : url,
      // 两位小数是 Schema.org price 的通用写法;金额来自当前市场币种。
      price: (product.priceCents / 100).toFixed(2),
      priceCurrency: product.currency,
      availability,
      ...(restocking?.expectedShipDate ? { availabilityStarts: restocking.expectedShipDate } : {}),
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": absoluteUrl(siteUrl, "/#organization") },
      ...(shippingDetails ? { shippingDetails } : {}),
      ...(returnPolicy ? { hasMerchantReturnPolicy: returnPolicy } : {}),
    },
  };
}

/** 列表页 / 系列页的 CollectionPage + ItemList 结构化数据。 */
export function collectionPageJsonLd({
  name,
  description,
  path,
  products,
  locale,
  siteUrl,
}: CollectionPageJsonLdOptions): JsonLdObject {
  const url = absoluteUrl(siteUrl, publicPath(locale, path));
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#collection`,
    url,
    name,
    description,
    isPartOf: { "@id": absoluteUrl(siteUrl, "/#website") },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: products.length,
      itemListElement: products.map((product, index) => {
        const productName =
          (locale === "zh" ? product.name?.zh || product.name?.en : product.name?.en) ||
          product.code;
        const firstImage = product.images?.find((img) => img.trim() !== "");
        return {
          "@type": "ListItem",
          position: index + 1,
          url: absoluteUrl(siteUrl, publicPath(locale, `/products/${product.code}`)),
          name: productName,
          ...(firstImage ? { image: absoluteUrl(siteUrl, firstImage) } : {}),
        };
      }),
    },
  };
}

/** 面包屑(商品页 / 系列页共用)。position 从 1 开始,item 一律绝对 URL。 */
export function breadcrumbJsonLd(
  entries: readonly BreadcrumbEntry[],
  siteUrl: string,
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: absoluteUrl(siteUrl, entry.path),
    })),
  };
}

/** 品牌实体:全站一份(根布局渲染)。 */
export function organizationJsonLd(siteUrl: string): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": absoluteUrl(siteUrl, "/#organization"),
    name: BRAND_NAME,
    legalName: ORGANIZATION_LEGAL_NAME,
    alternateName: ["OFFY", "isoffy"],
    description: "Original designer plush bag charms and collectible art toys by WHIMCORE.",
    url: siteOrigin(siteUrl),
    logo: absoluteUrl(siteUrl, ORGANIZATION_LOGO_PATH),
    contactPoint: {
      "@type": "ContactPoint",
      email: ORGANIZATION_SUPPORT_EMAIL,
      contactType: "customer support",
    },
    sameAs: [...ORGANIZATION_SAME_AS],
  };
}

/** 站点实体:全站一份(根布局渲染)。 */
export function websiteJsonLd(siteUrl: string): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": absoluteUrl(siteUrl, "/#website"),
    name: BRAND_NAME,
    alternateName: ["OFFY", "isoffy"],
    publisher: { "@id": absoluteUrl(siteUrl, "/#organization") },
    url: siteOrigin(siteUrl),
  };
}

/**
 * FAQ 答案的纯文本形式。
 *
 * 数据是 `FaqBlock[]`(段落 → 行内片段,含 `bold`),但 Schema.org 的
 * `acceptedAnswer.text` 是纯文本:只按顺序拼接片段文本(加粗与否不影响文字),
 * 段落之间用换行保留原来的分段。**不要**生成 `<strong>` —— 那会被当成字面量
 * 展示给搜索引擎,而不是强调。
 */
function faqAnswerText(blocks: readonly FaqBlock[]): string {
  return blocks.map((block) => block.map((segment) => segment.text).join("")).join("\n");
}

/** `/faq` 的 FAQPage:三个部分拉平成 11 条 Question(保持文档顺序)。 */
export function faqJsonLd(parts: readonly FaqPart[] = faqParts): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: parts.flatMap((part) =>
      part.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: faqAnswerText(item.a),
        },
      })),
    ),
  };
}
