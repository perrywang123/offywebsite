import type { Metadata } from "next";
import type { Product, ProductSeries, Series } from "@/lib/catalog/types";
import { extractEstimatedDelivery } from "@/lib/catalog/product-delivery";
import { extractProductStyling } from "@/lib/catalog/product-styling";
import { SWAN_QUEEN_GIFT_CODE } from "@/lib/order-gifts";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { publicPath, routing } from "@/i18n/routing";

export interface SearchCopy {
  title: string;
  description: string;
}

const DOLL_SERIES = new Set<ProductSeries>([
  "princess-lady",
  "outdoor-sporty",
  "playful-life",
  "limited-christmas-edition",
]);

const NON_DOLL_TITLE_RE = /\b(?:plush|bag\s+charm|tote|sticker|glasses|gift)\b/i;

const LEADING_DELIVERY_SENTENCE_RE =
  /^\*?\s*(?:estimated|est\.?)\s+delivery(?:\s+time)?\s*(?::\s*|(?:is\s+)?(?:within|in)\s+)\d{1,3}(?:\s*[-–—]\s*\d{1,3})?\s+(?:(?:calendar|business|working)\s+)?(?:days?|weeks?)(?:\s+(?:of|after)\s+placing\s+(?:your|an)\s+order)?\.?\s*/i;

const TRAILING_STYLING_SENTENCE_RE =
  /\s*\*?\s*(?:the\s+)?outfit(?:\s+and\s+glasses)?\s+(?:is|are)\s+securely\s+attached\s+to\s+offy(?:(?:\s+and\s+(?:is|are)\s+not\s+removable)?\.?(?:\s*glasses\s+come\s+unattached\s+for\s+diy\s+styling\.?)?)?$/i;

/** Draft handles (e.g. Shopify untitled-* creator gifts) stay accessible directly but stay out of search indexes. */
export function isDraftProductHandle(code: string | undefined): boolean {
  return Boolean(code && /^untitled-/i.test(code.trim()));
}

/** Approved editorial search copy; never a product/price snapshot. */
export const searchCopy: Record<string, SearchCopy> = {
  "/": {
    title: "is.offy | Designer Plush Bag Charms & Art Toys",
    description:
      "Discover OFFY plush bag charms with curly hair, statement glasses and a style all their own. Explore original designs and find your favorite look.",
  },
  "/products": {
    title: "Plush Bag Charms – Shop All OFFY Styles | is.offy",
    description:
      "Explore OFFY plush bag charms across Princess, Streetwear and Dress-up styles. Find the curly-haired companion that feels like you.",
  },
  "/collections": {
    title: "OFFY Plush Doll Collections & Series | is.offy",
    description: "Explore OFFY plush doll collections, from signature styles to limited editions.",
  },
  "/collections/princess-lady": {
    title: "Princess Series Plush Bag Charms | is.offy",
    description:
      "Discover the softer side of OFFY. Explore the Princess Series of plush bag charms, from delicate dresses to quietly confident everyday looks.",
  },
  "/collections/outdoor-sporty": {
    title: "Streetwear Series Plush Bag Charms | is.offy",
    description:
      "Bring OFFY along for the everyday. Explore streetwear-inspired plush bag charms with expressive outfits, curly hair and statement glasses.",
  },
  "/collections/playful-life": {
    title: "Dress-up Series Plush Bag Charms | is.offy",
    description:
      "Meet OFFY in a new look. Explore Dress-up Series plush bag charms with characterful outfits, signature curls and statement glasses.",
  },
  "/about": {
    title: "About is.offy – Original Plush Art Toys",
    description:
      "Get to know OFFY, the original character by WHIMCORE. Discover the idea behind the curls, the many looks and a little world made for self-expression.",
  },
  "/our-story": {
    title: "The Story of OFFY & Creator Gia | is.offy",
    description:
      "Meet Gia, OFFY's creator, and explore Briar Island, the original sketches and the many versions of one sleepy-eyed girl.",
  },
  "/bag-charm": {
    title: "Upcoming OFFY Bag Charm Collection | is.offy",
    description:
      "A first look at OFFY's upcoming bag charm collection. Explore the character previews and follow is.offy for future release updates.",
  },
  "/faq": {
    title: "OFFY FAQs – Orders, Shipping & Returns | is.offy",
    description:
      "Find answers to common questions about OFFY orders, shipping, returns and product details. Read our FAQs before placing an order.",
  },
};

/** Keep explicit merchant branding intact; an absolute title prevents Next's template doubling it. */
function branded(title: string): string {
  return /\bis\.?offy\b/i.test(title) ? title : `${title} | is.offy`;
}

function summary(text: string): string {
  const plain = text.replace(/\s+/g, " ").trim();
  if (plain.length <= 160) return plain;
  const prefix = plain.slice(0, 157);
  return `${prefix.slice(0, prefix.lastIndexOf(" ") > 100 ? prefix.lastIndexOf(" ") : prefix.length)}…`;
}

function isOrdinaryDollProduct(
  product: Pick<Product, "name"> & Partial<Pick<Product, "code" | "series">>,
): boolean {
  if (!product.series || !DOLL_SERIES.has(product.series)) return false;
  if (
    product.code === TOTE_GIFT_CODE ||
    product.code === SWAN_QUEEN_GIFT_CODE ||
    isDraftProductHandle(product.code)
  )
    return false;
  return !NON_DOLL_TITLE_RE.test(product.name.en);
}

/**
 * Extracts clean story text for search metadata and Product JSON-LD by stripping recognized
 * standalone delivery and attachment boilerplate whenever story copy remains.
 */
export function cleanProductDescriptionText(
  product: Pick<Product, "name" | "description" | "descriptionBlocks">,
  locale: string,
  separator = " ",
): string {
  const name = locale === "zh" ? product.name.zh || product.name.en : product.name.en;
  const rawDescription = (
    locale === "zh" ? product.description.zh || product.description.en : product.description.en
  ).trim();
  const blocks = (locale === "zh" ? product.descriptionBlocks?.zh : undefined)?.length
    ? product.descriptionBlocks?.zh
    : product.descriptionBlocks?.en;

  if (blocks?.length) {
    const afterStyling = extractProductStyling(blocks).description;
    const afterDelivery = extractEstimatedDelivery(afterStyling).description;
    const cleaned = afterDelivery
      .map((b) => b.text.trim())
      .filter(Boolean)
      .join(separator)
      .trim();
    if (cleaned) return cleaned;
  }

  if (rawDescription) {
    const stripped = rawDescription
      .replace(LEADING_DELIVERY_SENTENCE_RE, "")
      .replace(TRAILING_STYLING_SENTENCE_RE, "")
      .trim();
    if (stripped) return stripped;
    return rawDescription;
  }

  const fallbackBlocks = blocks
    ?.map((b) => b.text.trim())
    .filter(Boolean)
    .join(separator)
    .trim();
  return fallbackBlocks || name;
}

export function productImageAlt(
  product: Pick<Product, "name"> & Partial<Pick<Product, "code" | "series" | "imageAlts">>,
  index: number,
  locale: string,
): string {
  const explicit = product.imageAlts?.[index]?.trim();
  if (explicit) return explicit;
  const name = locale === "zh" ? product.name.zh || product.name.en : product.name.en;
  if (locale === "zh") return index === 0 ? name : `${name} 细节图 ${index + 1}`;
  if (isOrdinaryDollProduct(product)) {
    return index === 0
      ? `${name} – OFFY plush bag charm`
      : `${name} – OFFY plush bag charm view ${index + 1}`;
  }
  return index === 0 ? `${name} – is.offy` : `${name} – view ${index + 1}`;
}

/** Absolute origins are added by Next using metadataBase. Market queries never enter the canonical. */
export function pageAlternates(locale: string, path: string) {
  return {
    canonical: publicPath(locale, path),
    languages: {
      ...Object.fromEntries(routing.locales.map((l) => [l, publicPath(l, path)])),
      "x-default": publicPath(routing.defaultLocale, path),
    },
  };
}

export function pageMetadata(locale: string, path: string, copy: SearchCopy): Metadata {
  const url = publicPath(locale, path);
  return {
    title: { absolute: copy.title },
    description: copy.description,
    alternates: pageAlternates(locale, path),
    openGraph: {
      title: copy.title,
      description: copy.description,
      url,
      siteName: "is.offy",
      type: "website",
      locale: locale === "zh" ? "zh_CN" : "en_US",
      images: [{ url: "/assets/hero/hero-brand.jpg", width: 3250, height: 2041, alt: "is.offy" }],
    },
  };
}

export function productSearchCopy(
  product: Pick<Product, "name" | "description" | "seo" | "descriptionBlocks"> &
    Partial<Pick<Product, "code" | "series">>,
  locale: string,
): SearchCopy {
  const name = locale === "zh" ? product.name.zh || product.name.en : product.name.en;
  const explicitTitle = product.seo?.title?.trim();
  let title: string;
  if (explicitTitle) {
    title = branded(explicitTitle);
  } else if (locale !== "zh" && isOrdinaryDollProduct(product)) {
    const candidate = branded(`${name} Plush Bag Charm`);
    title = candidate.length <= 65 ? candidate : branded(name);
  } else {
    title = branded(name);
  }

  return {
    title,
    description:
      product.seo?.description?.trim() ||
      summary(cleanProductDescriptionText(product, locale, " ")),
  };
}

export function seriesSearchCopy(
  series: Pick<Series, "slug" | "seo" | "name" | "tagline">,
): SearchCopy {
  const fallback = searchCopy[`/collections/${series.slug}`];
  const title = series.seo?.title?.trim();
  return {
    title: title ? branded(title) : (fallback?.title ?? branded(series.name.en)),
    description:
      series.seo?.description?.trim() ||
      fallback?.description ||
      summary(series.tagline.en || `Explore ${series.name.en} from OFFY.`),
  };
}
