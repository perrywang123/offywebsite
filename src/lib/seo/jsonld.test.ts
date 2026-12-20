import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/catalog/types";
import { faqParts } from "@/lib/faq";
import {
  ORGANIZATION_LOGO_PATH,
  ORGANIZATION_SAME_AS,
  breadcrumbJsonLd,
  collectionPageJsonLd,
  faqJsonLd,
  organizationJsonLd,
  productJsonLd,
  websiteJsonLd,
} from "./jsonld";

const SITE = "https://isoffy.com";

const PRODUCT: Product = {
  code: "black-pearl",
  slug: "black-pearl",
  series: "princess-lady",
  name: { en: "DOTTY DARLING", zh: "黑珍珠" },
  description: { en: "A tiny pearl with a big mood.", zh: "一颗很有态度的小珍珠。" },
  priceCents: 4590,
  currency: "USD",
  dimensions: null,
  images: [
    "/assets/hero/hero-brand.jpg",
    "https://cdn.shopify.com/s/files/1/0999/4174/4929/files/02.jpg?v=1",
  ],
  emotionTags: { en: [], zh: [] },
  featured: false,
  isAvailable: true,
  isUpcoming: false,
  isQuoteOnly: false,
  sortOrder: 0,
  skuCode: "OFFY-CPL-01",
};

const offersOf = (ld: Record<string, unknown>) => ld.offers as Record<string, unknown>;

describe("productJsonLd", () => {
  it("links a stable product URL, seller, applicable shipping and truthful return policy without inventing reviews", () => {
    const ld = productJsonLd({ product: PRODUCT, locale: "en", siteUrl: SITE });
    expect(ld).toMatchObject({
      "@id": `${SITE}/products/black-pearl#product`,
      url: `${SITE}/products/black-pearl`,
    });
    expect(offersOf(ld).seller).toEqual({ "@id": `${SITE}/#organization` });
    expect(ld).not.toHaveProperty("aggregateRating");
    expect(ld).not.toHaveProperty("gtin");
    expect(offersOf(ld).shippingDetails).toMatchObject({
      "@type": "OfferShippingDetails",
      shippingRate: { "@type": "MonetaryAmount", value: "15.00", currency: "USD" },
      shippingDestination: { "@type": "DefinedRegion" },
    });
    expect(offersOf(ld).hasMerchantReturnPolicy).toMatchObject({
      "@type": "MerchantReturnPolicy",
      returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      merchantReturnLink: `${SITE}/policies/returns`,
    });
  });

  it("emits PreOrder availability and availabilityStarts for confirmed first releases", () => {
    const ld = productJsonLd({
      product: {
        ...PRODUCT,
        isAvailable: true,
        purchaseStatus: { kind: "restocking", firstRelease: true, expectedShipDate: "2027-01-07" },
      },
      locale: "en",
      siteUrl: SITE,
    });
    expect(offersOf(ld)).toMatchObject({
      availability: "https://schema.org/PreOrder",
      availabilityStarts: "2027-01-07",
    });
  });

  it("emits BackOrder availability and availabilityStarts for purchasable restocking products", () => {
    const ld = productJsonLd({
      product: {
        ...PRODUCT,
        isAvailable: true,
        purchaseStatus: { kind: "restocking", expectedShipDate: "2027-01-07" },
      },
      locale: "en",
      siteUrl: SITE,
    });
    expect(offersOf(ld)).toMatchObject({
      availability: "https://schema.org/BackOrder",
      availabilityStarts: "2027-01-07",
    });

    const undated = productJsonLd({
      product: { ...PRODUCT, isAvailable: true, purchaseStatus: { kind: "restocking" } },
      locale: "en",
      siteUrl: SITE,
    });
    expect(offersOf(undated).availability).toBe("https://schema.org/BackOrder");
    expect(offersOf(undated)).not.toHaveProperty("availabilityStarts");
  });

  it("does not infer transit from a calendar-day total or assign it to other countries", () => {
    const ld = productJsonLd({
      product: PRODUCT,
      locale: "en",
      siteUrl: SITE,
      country: "GB",
      estimatedDelivery: "10–15 calendar days",
    });
    expect(offersOf(ld).shippingDetails).not.toHaveProperty("deliveryTime");
  });

  it("reports the verified local transit range separately from dispatch", () => {
    const ld = productJsonLd({
      product: PRODUCT,
      locale: "en",
      siteUrl: SITE,
      country: "SG",
      estimatedDelivery: "4–10 business days after dispatch",
    });
    expect(offersOf(ld).shippingDetails).not.toHaveProperty("deliveryTime.handlingTime");
    expect(offersOf(ld).shippingDetails).toMatchObject({
      shippingDestination: { addressCountry: "SG" },
      deliveryTime: { transitTime: { minValue: 4, maxValue: 10, unitCode: "DAY" } },
    });
  });

  it("strips standalone delivery and attachment notes from Product.description when story copy remains", () => {
    const ld = productJsonLd({
      product: {
        ...PRODUCT,
        description: {
          en: "* Estimated delivery within 10–15 calendar days of placing your order. Wrapped in a soft open-knit mint dress.",
          zh: "",
        },
        descriptionBlocks: {
          en: [
            {
              text: "* Estimated delivery within 10–15 calendar days of placing your order.",
              bold: false,
            },
            { text: "Wrapped in a soft open-knit mint dress.", bold: false },
            {
              text: "*Outfit is securely attached to OFFY. Glasses come unattached for DIY styling.",
              bold: false,
            },
          ],
          zh: [],
        },
      },
      locale: "en",
      siteUrl: SITE,
    });
    expect(ld.description).toBe("Wrapped in a soft open-knit mint dress.");
  });
  it("emits the Product + Offer shape Google expects", () => {
    const ld = productJsonLd({ product: PRODUCT, locale: "en", siteUrl: SITE });

    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "DOTTY DARLING",
      description: "A tiny pearl with a big mood.",
      sku: "OFFY-CPL-01",
      brand: { "@type": "Brand", name: "is.offy" },
      offers: {
        "@type": "Offer",
        url: "https://isoffy.com/products/black-pearl",
        price: "45.90",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    });
  });

  it("lists every image as an absolute URL, leaving CDN URLs untouched", () => {
    const ld = productJsonLd({ product: PRODUCT, locale: "en", siteUrl: SITE });

    expect(ld.image).toEqual([
      "https://isoffy.com/assets/hero/hero-brand.jpg",
      "https://cdn.shopify.com/s/files/1/0999/4174/4929/files/02.jpg?v=1",
    ]);
  });

  it("takes price and currency from the product — never hardcodes USD", () => {
    // Shopify returns the visitor's market currency. A UK visitor seeing £37.90
    // must get GBP in the Offer too, otherwise Google flags a price mismatch.
    const ld = productJsonLd({
      product: { ...PRODUCT, priceCents: 3790, currency: "GBP" },
      locale: "en",
      siteUrl: SITE,
    });

    expect(offersOf(ld)).toMatchObject({ price: "37.90", priceCurrency: "GBP" });
  });

  it("always writes the price with two decimals", () => {
    const ld = productJsonLd({
      product: { ...PRODUCT, priceCents: 5000 },
      locale: "en",
      siteUrl: SITE,
    });

    expect(offersOf(ld).price).toBe("50.00");
  });

  it("marks sold-out products OutOfStock", () => {
    const ld = productJsonLd({
      product: { ...PRODUCT, isAvailable: false },
      locale: "en",
      siteUrl: SITE,
    });

    expect(offersOf(ld).availability).toBe("https://schema.org/OutOfStock");
  });

  it("omits sku when the merchant has not set one", () => {
    const ld = productJsonLd({
      product: { ...PRODUCT, skuCode: undefined },
      locale: "en",
      siteUrl: SITE,
    });

    expect(ld).not.toHaveProperty("sku");
  });

  it("uses the localized name/description, and falls back to description blocks when description is empty", () => {
    const zh = productJsonLd({ product: PRODUCT, locale: "zh", siteUrl: SITE });
    expect(zh.name).toBe("黑珍珠");
    expect(zh.description).toBe("一颗很有态度的小珍珠。");

    const fromBlocks = productJsonLd({
      product: {
        ...PRODUCT,
        description: { en: "", zh: "" },
        descriptionBlocks: {
          en: [
            { text: "Lead line", bold: true },
            { text: "Body copy", bold: false },
          ],
          zh: [],
        },
      },
      locale: "en",
      siteUrl: SITE,
    });
    expect(fromBlocks.description).toBe("Lead line\nBody copy");
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers items from 1 and makes every item URL absolute", () => {
    const ld = breadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: "Shop", path: "/products" },
        { name: "Princess Lady", path: "/collections/princess-lady" },
        { name: "DOTTY DARLING", path: "/products/black-pearl" },
      ],
      SITE,
    );

    expect(ld).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://isoffy.com/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Shop",
          item: "https://isoffy.com/products",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Princess Lady",
          item: "https://isoffy.com/collections/princess-lady",
        },
        {
          "@type": "ListItem",
          position: 4,
          name: "DOTTY DARLING",
          item: "https://isoffy.com/products/black-pearl",
        },
      ],
    });
  });
});

describe("organizationJsonLd / websiteJsonLd", () => {
  it("Organization carries the brand, legal name, contact point, real logo path and Instagram profile", () => {
    expect(organizationJsonLd(SITE)).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "is.offy",
      legalName: "Whimcore Cultural Creative Co., Limited",
      url: "https://isoffy.com",
      logo: "https://isoffy.com/assets/brand/is-offy-logo.png",
      sameAs: ["https://www.instagram.com/is.offy"],
      contactPoint: {
        "@type": "ContactPoint",
        email: "contact@whimcoreofficial.com",
        contactType: "customer support",
      },
      "@id": `${SITE}/#organization`,
      alternateName: ["OFFY", "isoffy"],
    });
    expect(ORGANIZATION_SAME_AS).toEqual(["https://www.instagram.com/is.offy"]);
  });

  it("logo path points at a file that actually exists in public/", () => {
    const file = join(process.cwd(), "public", ORGANIZATION_LOGO_PATH.replace(/^\/+/, ""));
    expect(existsSync(file)).toBe(true);
  });

  it("WebSite is the site itself, not a search action we do not have", () => {
    expect(websiteJsonLd(SITE)).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "is.offy",
      url: "https://isoffy.com",
      "@id": `${SITE}/#website`,
      alternateName: ["OFFY", "isoffy"],
      publisher: { "@id": `${SITE}/#organization` },
    });
  });
});

describe("faqJsonLd", () => {
  const items = faqParts.flatMap((part) => part.items);

  it("flattens all three parts into 11 Questions with their source wording", () => {
    const ld = faqJsonLd(faqParts);
    const questions = ld.mainEntity as Array<Record<string, unknown>>;

    expect(ld["@context"]).toBe("https://schema.org");
    expect(ld["@type"]).toBe("FAQPage");
    expect(questions).toHaveLength(11);
    expect(questions.map((q) => q.name)).toEqual(items.map((item) => item.q));
    expect(questions.every((q) => q["@type"] === "Question")).toBe(true);
  });

  it("flattens FaqBlock[] to plain text — no <strong>, no HTML tags", () => {
    const questions = faqJsonLd(faqParts).mainEntity as Array<Record<string, unknown>>;

    questions.forEach((question, index) => {
      const answer = question.acceptedAnswer as Record<string, unknown>;
      const expected = items[index].a
        .map((block) => block.map((segment) => segment.text).join(""))
        .join("\n");

      expect(answer["@type"]).toBe("Answer");
      expect(answer.text).toBe(expected);
      expect(answer.text).not.toContain("<");
      expect(answer.text).not.toContain(">");
    });

    // Spot-check that the bold lead is present as plain text, not markup.
    const dispatch = questions[1].acceptedAnswer as Record<string, unknown>;
    expect(JSON.stringify(questions)).not.toMatch(/72 hours|72-hour/);
    expect(dispatch.text).toMatch(/^In-Stock Items: We’ll email you a tracking number/);
  });
});

describe("collectionPageJsonLd", () => {
  it("emits CollectionPage with ordered ItemList entries pointing to live product URLs", () => {
    const ld = collectionPageJsonLd({
      name: "Plush Bag Charms",
      description: "Explore OFFY plush bag charms.",
      path: "/products",
      products: [PRODUCT],
      locale: "en",
      siteUrl: SITE,
    });
    expect(ld).toEqual({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      "@id": `${SITE}/products#collection`,
      url: `${SITE}/products`,
      name: "Plush Bag Charms",
      description: "Explore OFFY plush bag charms.",
      isPartOf: { "@id": `${SITE}/#website` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: 1,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            url: `${SITE}/products/black-pearl`,
            name: "DOTTY DARLING",
            image: `${SITE}/assets/hero/hero-brand.jpg`,
          },
        ],
      },
    });
  });
});

it("leaves US order-value shipping to the account rules on all offers", () => {
  const ld = (country: string) =>
    offersOf(productJsonLd({ product: PRODUCT, locale: "en", siteUrl: SITE, country }));
  expect(ld("US")).not.toHaveProperty("shippingDetails");
  expect(ld("GB").shippingDetails).toMatchObject({
    shippingDestination: { addressCountry: "GB" },
  });
});
