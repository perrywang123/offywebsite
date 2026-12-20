import { describe, expect, it } from "vitest";
import approved from "../../../docs/design/seo-phase1-preview/copy-preview.json";
import {
  isDraftProductHandle,
  pageMetadata,
  productImageAlt,
  productSearchCopy,
  searchCopy,
  seriesSearchCopy,
} from "./metadata";

describe("approved search metadata", () => {
  it.each(["/", "/products", "/about", "/our-story", "/faq", "/bag-charm"])(
    "uses the reviewed title and summary for %s with matching page signals",
    (path) => {
      const copy = searchCopy[path];
      const expected = approved.pages.find((page) => page.path === path)!;
      expect(copy).toEqual({ title: expected.title, description: expected.description });
      const result = pageMetadata("en", path, copy);
      expect(result.title).toEqual({ absolute: expected.title });
      expect(result.alternates).toEqual({
        canonical: path,
        languages: { en: path, "x-default": path },
      });
      expect(result.openGraph).toMatchObject({
        title: expected.title,
        description: expected.description,
        url: path,
        siteName: "is.offy",
      });
    },
  );

  it("never silently advertises the upcoming teaser as purchasable stock", () => {
    expect(searchCopy["/bag-charm"].title).toContain("Upcoming");
    expect(searchCopy["/bag-charm"].description).toContain("upcoming");
  });

  it("uses individual nonblank Shopify SEO fields and avoids adding the brand twice", () => {
    expect(
      productSearchCopy(
        {
          name: { en: "LIVE NAME", zh: "" },
          description: { en: "Live product copy", zh: "" },
          seo: { title: "  Custom | is.offy  ", description: " " },
        },
        "en",
      ),
    ).toEqual({ title: "Custom | is.offy", description: "Live product copy" });
    expect(
      productSearchCopy(
        {
          name: { en: "LIVE NAME", zh: "" },
          description: { en: "Live product copy", zh: "" },
          seo: { title: null, description: "Merchant SEO description" },
        },
        "en",
      ),
    ).toEqual({ title: "LIVE NAME | is.offy", description: "Merchant SEO description" });
  });

  it("uses current product text when SEO is missing and does not invent a product type", () => {
    const result = productSearchCopy(
      {
        name: { en: "GIFT TOTE", zh: "" },
        description: { en: "", zh: "" },
        descriptionBlocks: { en: [{ text: "Current Shopify paragraph", bold: false }], zh: [] },
      },
      "en",
    );
    expect(result).toEqual({
      title: "GIFT TOTE | is.offy",
      description: "Current Shopify paragraph",
    });
    expect(result.title).not.toContain("Plush Bag Charm");
  });

  it("appends Plush Bag Charm to ordinary doll products when Shopify SEO title is absent, without touching merch or gifts", () => {
    expect(
      productSearchCopy(
        {
          code: "mint-breeze",
          series: "princess-lady",
          name: { en: "MINT BREEZE", zh: "" },
          description: { en: "Wrapped in a mint dress.", zh: "" },
        },
        "en",
      ),
    ).toEqual({
      title: "MINT BREEZE Plush Bag Charm | is.offy",
      description: "Wrapped in a mint dress.",
    });

    // Merch, order gifts, and explicit Shopify SEO titles are never altered with Plush Bag Charm
    expect(
      productSearchCopy(
        {
          code: "daydreaming-tote-bag",
          series: "merch",
          name: { en: "DAYDREAMING TOTE BAG", zh: "" },
          description: { en: "Cotton tote.", zh: "" },
        },
        "en",
      ).title,
    ).toBe("DAYDREAMING TOTE BAG | is.offy");

    expect(
      productSearchCopy(
        {
          code: "swan-princess",
          series: "princess-lady",
          name: { en: "SWAN QUEEN", zh: "" },
          description: { en: "Limited edition gift.", zh: "" },
        },
        "en",
      ).title,
    ).toBe("SWAN QUEEN | is.offy");
  });

  it("strips standalone delivery and attachment boilerplate from fallback meta descriptions when story copy remains", () => {
    const fromBlocks = productSearchCopy(
      {
        code: "mint-breeze",
        series: "princess-lady",
        name: { en: "MINT BREEZE", zh: "" },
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
      "en",
    );
    expect(fromBlocks.description).toBe("Wrapped in a soft open-knit mint dress.");

    const fromPlain = productSearchCopy(
      {
        code: "lemon-fizz",
        series: "princess-lady",
        name: { en: "LEMON FIZZ", zh: "" },
        description: {
          en: "*Estimated delivery within 10–15 calendar days of placing your order. Features a cozy lemon mini dress.",
          zh: "",
        },
      },
      "en",
    );
    expect(fromPlain.description).toBe("Features a cozy lemon mini dress.");
  });

  it("prefers Shopify image altText and falls back to descriptive category-aware alt text", () => {
    const doll = {
      code: "mint-breeze",
      series: "princess-lady" as const,
      name: { en: "MINT BREEZE", zh: "MINT BREEZE" },
      imageAlts: ["Custom Shopify mint doll alt", null],
    };
    expect(productImageAlt(doll, 0, "en")).toBe("Custom Shopify mint doll alt");
    expect(productImageAlt(doll, 1, "en")).toBe("MINT BREEZE – OFFY plush bag charm view 2");
    expect(productImageAlt({ ...doll, imageAlts: undefined }, 0, "en")).toBe(
      "MINT BREEZE – OFFY plush bag charm",
    );
    expect(
      productImageAlt(
        { code: "tote", series: "merch", name: { en: "SLEEPING TOTE BAG", zh: "" } },
        0,
        "en",
      ),
    ).toBe("SLEEPING TOTE BAG – is.offy");
  });

  it("flags untitled-* draft handles for noindex and sitemap exclusion", () => {
    expect(isDraftProductHandle("untitled-nov-22-at-12-31-am")).toBe(true);
    expect(isDraftProductHandle("mint-breeze")).toBe(false);
  });

  it("prefers Shopify collection SEO while keeping a reviewed series fallback", () => {
    expect(
      seriesSearchCopy({
        slug: "princess-lady",
        name: { en: "OFFY Princess Series", zh: "OFFY Princess Series" },
        tagline: { en: "Romanticize the everyday", zh: "Romanticize the everyday" },
        seo: { title: "Shopify title", description: null },
      }),
    ).toEqual({
      title: "Shopify title | is.offy",
      description: approved.pages.find((p) => p.path === "/collections/princess-lady")!.description,
    });
  });

  it("falls back to current Shopify series copy when no editorial search copy exists", () => {
    expect(
      seriesSearchCopy({
        slug: "limited-christmas-edition",
        name: { en: "Shopify holiday collection", zh: "Shopify holiday collection" },
        tagline: { en: "Two winter looks.", zh: "Two winter looks." },
      }),
    ).toEqual({ title: "Shopify holiday collection | is.offy", description: "Two winter looks." });
  });
});
