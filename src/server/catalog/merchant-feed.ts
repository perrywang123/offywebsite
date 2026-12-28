import { env } from "../../lib/env";
import type { MerchantCountry } from "../../lib/merchant-market";
import { SWAN_QUEEN_GIFT_CODE } from "../../lib/order-gifts";
import { SHOPIFY_VARIANT_ID, TOTE_GIFT_CODE } from "../../lib/tote-gift";
import { isDraftProductHandle } from "../../lib/seo/metadata";
import { extractEstimatedDelivery } from "../../lib/catalog/product-delivery";
import { extractProductStyling } from "../../lib/catalog/product-styling";
import { merchantAttributes } from "./merchant-attributes";
import { BRAND_NAME } from "../../lib/seo/jsonld";
import { CatalogUnavailableError } from "../shopify/storefront";
import { merchantProducts, type MerchantNode } from "../shopify/merchant-products";
import { mapShopifyProduct } from "../shopify/products";
import { toLiveDetail } from "./live";

const seriesNames: Record<string, string> = {
  "princess-lady": "Princess Series",
  "outdoor-sporty": "Streetwear Series",
  "playful-life": "Dress-Up Series",
  "limited-christmas-edition": "Limited Christmas Edition",
};

// Keep the US pilot fixed across Shopify renames, handle changes and catalog reordering.
const usTitlePilotIds = new Set([
  "gid://shopify/Product/10557488628001", // Mint Breeze
  "gid://shopify/Product/10557514711329", // Pink Mallow
  "gid://shopify/Product/10557544202529", // Petite Bunny
  "gid://shopify/Product/10557545414945", // Burger Doll
  "gid://shopify/Product/10562078572833", // Slowday
]);

function clean(text: string, limit = 5000) {
  const plain = text
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(plain).slice(0, limit).join("").trim();
}
function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return false;
  return (
    [...value].reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 === 0 ? 1 : 3), 0) % 10 ===
    0
  );
}
function isImage(value: string) {
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    url.hostname === "cdn.shopify.com" &&
    !url.username &&
    !url.password
  );
}
function merchantTitle(
  { id, title }: MerchantNode,
  country: MerchantCountry,
  tote: boolean,
  series: string,
  description: string,
) {
  const name = title
    .trim()
    .replace(/^Offy\s+/i, "")
    .replace(
      /\s*[-–—]\s*(?:Available for Individual Purchase|US Exclusive Drop|Drops [a-z]{3} \d{1,2} at \d{1,2}(?::\d\d)? [ap]m ET)$/i,
      "",
    )
    .replace(/\s+(?:Plush Bag Charm|(?:Illustrated )?Tote Bag)$/i, "")
    .trim();
  if (!name) return "";
  const design = name.replace(/\p{Lu}[\p{Lu}]+/gu, (word) =>
    word === "OFFY" ? word : word[0] + word.slice(1).toLowerCase(),
  );
  if (country === "US" && !tote && usTitlePilotIds.has(id)) {
    return clean(`${BRAND_NAME} ${design} Plush Bag Charm – OFFY ${series}`, 150);
  }
  const base = design.includes("OFFY") ? design : "OFFY " + design;
  const bagType = /\billustrated\b/i.test(title + " " + description)
    ? "Illustrated Tote Bag"
    : "Tote Bag";
  return clean(base + " " + (tote ? bagType : "Plush Bag Charm – " + series), 150);
}

function merchantDescription(node: MerchantNode, product: ReturnType<typeof toLiveDetail>) {
  const paragraphs = product.descriptionBlocks?.en;
  const blocks = paragraphs?.length ? paragraphs : [{ text: node.description, bold: false }];
  const styled = extractProductStyling(blocks).description;
  const content = extractEstimatedDelivery(styled)
    .description.map((b) => clean(b.text))
    .filter(
      (t) =>
        t &&
        !/^(?:release date\s*:|available for preview now\.|\*?\s*All outfits and glasses are securely attached and are not removable\.?$)/i.test(
          t,
        ),
    );
  return clean([...new Set(content)].join(" "));
}

function offer(node: MerchantNode, country: MerchantCountry, now: Date) {
  const code = node.handle;
  if (
    isDraftProductHandle(code) ||
    code === TOTE_GIFT_CODE ||
    code === SWAN_QUEEN_GIFT_CODE ||
    node.displayOnly?.value === "true"
  )
    return "excluded";
  const variant = node.variants.nodes[0];
  if (!variant || !SHOPIFY_VARIANT_ID.test(variant.id)) return "variant";
  const product = toLiveDetail(code, mapShopifyProduct(node, code));
  if (
    product.isUpcoming ||
    product.purchaseStatus?.kind === "on-hold" ||
    product.isQuoteOnly ||
    product.priceCents <= 0
  )
    return "unlisted";
  const tote = /\btote bag\b/i.test(product.name.en);
  const series = seriesNames[product.series];
  if (!tote && !series) return "unknown_category";
  if (!product.images[0] || !isImage(product.images[0])) return "image";
  const images = [...new Set(product.images.filter(isImage))].slice(0, 10);
  const description = merchantDescription(node, product);
  const title = merchantTitle(node, country, tote, series, description);
  if (!title || !description) return "content";
  const gtin = variant.barcode?.trim();
  const mpn = clean(node.mpn?.value ?? "");
  if ((gtin && !validGtin(gtin)) || mpn.length > 70) return "identifier";

  const status = product.purchaseStatus;
  // Coming Soon products cannot be ordered. Only previously released items accept restock orders.
  const backorder = product.isAvailable && status?.kind === "restocking";
  const date = backorder ? status.expectedShipDate : undefined;
  if (backorder) {
    const last = new Date(now);
    last.setUTCFullYear(now.getUTCFullYear() + 1);
    if (!date || date <= now.toISOString().slice(0, 10) || date > last.toISOString().slice(0, 10))
      return "ship_date";
  }
  const id = variant.id.split("/").at(-1)!;
  const link = new URL("/products/" + encodeURIComponent(code), env.SITE_URL);
  link.searchParams.set("country", country);
  const fields: Record<string, string | undefined> = {
    id,
    title,
    description,
    link: link.href,
    image_link: images[0],
    availability: !product.isAvailable ? "out_of_stock" : backorder ? "backorder" : "in_stock",
    availability_date: date ? date + "T00:00:00Z" : undefined,
    price: `${(product.priceCents / 100).toFixed(2)} ${product.currency}`,
    brand: BRAND_NAME,
    condition: "new",
    google_product_category: tote ? "3032" : "1259",
    product_type: tote
      ? "Bags & Accessories > Handbags > Tote Bags"
      : "Bags & Accessories > Bag Charms > Plush Bag Charms > " + series,
    ...merchantAttributes(node, tote, description),
    custom_label_0: product.series,
    gtin,
    mpn,
    identifier_exists: gtin || mpn ? undefined : "no",
  };
  const entries = Object.entries(fields);
  for (const image of images.slice(1)) entries.push(["additional_image_link", image]);
  const xml = entries
    .map(([key, value]) => (value ? `<g:${key}>${escapeXml(value)}</g:${key}>` : ""))
    .join("");
  return { id, xml: `<item>${xml}</item>` };
}

export async function merchantFeed(country: MerchantCountry) {
  const nodes = await merchantProducts(country);
  const now = new Date();
  const items = new Map<string, string>();
  for (const node of nodes) {
    const item = offer(node, country, now);
    if (typeof item === "string") {
      if (item !== "excluded" && item !== "unlisted")
        console.warn("Merchant offer omitted", { country, handle: node.handle, reason: item });
      continue;
    }
    if (items.has(item.id)) throw new CatalogUnavailableError();
    items.set(item.id, item.xml);
  }
  if (!items.size) throw new CatalogUnavailableError();
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel><title>is.offy · ${country}</title><link>${escapeXml(env.SITE_URL)}</link><description>OFFY plush bag charms and tote bags</description>
${[...items.values()].join("\n")}
</channel></rss>`;
}
