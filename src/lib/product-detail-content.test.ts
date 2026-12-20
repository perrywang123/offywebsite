import { describe, expect, it } from "vitest";
import {
  defaultProductDetailContent,
  isProductDetailDestination,
  isProductDetailImageSource,
  productDetailContentVersionSchema,
  productDetailMediaPrefix,
} from "./product-detail-content";

describe("product-detail-content schema & defaults", () => {
  it("provides verified official default copy and conservative default toggles", () => {
    const defaults = defaultProductDetailContent();
    expect(defaults.guides.enabled).toBe(true);
    expect(defaults.guides.source).toBe("shopify");
    expect(defaults.guides.items).toHaveLength(2);
    expect(defaults.guides.items[0].alt).toContain("height 18 cm");
    expect(defaults.guides.items[1].alt).toContain("polyester body");

    expect(defaults.specs.display).toBe("collapsed");
    expect(defaults.specs.heading).toBe("Details, sizing & shipping");
    expect(defaults.specs.items).toHaveLength(4);
    expect(defaults.specs.items[0].body).toContain("±0.5 cm");
    expect(defaults.specs.items[0].body).toContain("±1–2 cm");
    expect(defaults.specs.items[1].body).toContain("Polyester body");
    expect(defaults.specs.items[1].body).toContain("Do not bleach, iron, or dry clean.");
    expect(defaults.specs.items[2].linkHref).toBe("/faq");
    expect(defaults.specs.items[3].linkHref).toBe("/policies/returns");

    expect(productDetailContentVersionSchema.parse({ revision: 0, content: defaults })).toEqual({
      revision: 0,
      content: defaults,
    });
  });

  it("validates image sources and destinations safely", () => {
    expect(isProductDetailImageSource(`${productDetailMediaPrefix}${"a".repeat(64)}`)).toBe(true);
    expect(isProductDetailImageSource("https://cdn.shopify.com/s/files/1/size-guide.png")).toBe(
      true,
    );
    expect(isProductDetailImageSource("/assets/specs/size.webp")).toBe(true);
    expect(isProductDetailImageSource("https://evil.example/img.png")).toBe(false);
    expect(isProductDetailImageSource("javascript:alert(1)")).toBe(false);
    expect(isProductDetailImageSource(`${productDetailMediaPrefix}not-a-hash`)).toBe(false);

    expect(isProductDetailDestination("/faq")).toBe(true);
    expect(isProductDetailDestination("/policies/returns")).toBe(true);
    expect(isProductDetailDestination("https://isoffy.com/faq")).toBe(true);
    expect(isProductDetailDestination("javascript:alert(1)")).toBe(false);
    expect(isProductDetailDestination("//evil.example")).toBe(false);
    expect(isProductDetailDestination("/\\evil.example")).toBe(false);
    expect(isProductDetailDestination("https://user@evil.example")).toBe(false);
  });

  it("requires image and alt for enabled custom guide items when custom mode is active", () => {
    const content = defaultProductDetailContent();
    content.guides.enabled = true;
    content.guides.source = "custom";
    // Default slots have empty image URLs -> must fail when active in custom mode
    expect(() => productDetailContentVersionSchema.parse({ revision: 0, content })).toThrow();

    content.guides.items[0].image = `${productDetailMediaPrefix}${"b".repeat(64)}`;
    content.guides.items[1].enabled = false;
    expect(
      productDetailContentVersionSchema.parse({ revision: 0, content }).content.guides.source,
    ).toBe("custom");

    // When master toggle is off, blank custom slots are tolerated
    const hidden = defaultProductDetailContent();
    hidden.guides.enabled = false;
    hidden.guides.source = "custom";
    expect(
      productDetailContentVersionSchema.parse({ revision: 0, content: hidden }).content.guides
        .enabled,
    ).toBe(false);
  });

  it("supports hidden, collapsed, and expanded specs display modes and rejects invalid links or duplicates", () => {
    for (const display of ["hidden", "collapsed", "expanded"] as const) {
      const content = defaultProductDetailContent();
      content.specs.display = display;
      expect(
        productDetailContentVersionSchema.parse({ revision: 1, content }).content.specs.display,
      ).toBe(display);
    }

    // Half-filled link pair is rejected
    const halfLink = defaultProductDetailContent();
    halfLink.specs.items[0].linkLabel = "FAQ";
    halfLink.specs.items[0].linkHref = "";
    expect(() =>
      productDetailContentVersionSchema.parse({ revision: 1, content: halfLink }),
    ).toThrow();

    // Duplicate spec IDs are rejected
    const dup = defaultProductDetailContent();
    dup.specs.items.push({ ...dup.specs.items[0] });
    expect(() => productDetailContentVersionSchema.parse({ revision: 1, content: dup })).toThrow();

    // Blank heading is allowed when hidden, rejected when visible
    const hiddenBlank = defaultProductDetailContent();
    hiddenBlank.specs.display = "hidden";
    hiddenBlank.specs.heading = "";
    expect(
      productDetailContentVersionSchema.parse({ revision: 1, content: hiddenBlank }).content.specs
        .display,
    ).toBe("hidden");

    const visibleBlank = defaultProductDetailContent();
    visibleBlank.specs.display = "expanded";
    visibleBlank.specs.heading = "";
    expect(() =>
      productDetailContentVersionSchema.parse({ revision: 1, content: visibleBlank }),
    ).toThrow();
  });
});

it("upgrades only an exact saved default shipping paragraph, preserving custom copy", () => {
  const content = defaultProductDetailContent();
  const shipping = content.specs.items[2];
  const current = shipping.body;
  expect(current).not.toContain("72 hours");
  expect(current).toContain("US rates depend on order value");
  shipping.body =
    "Worldwide shipping $15 USD per order ($20 USD for US orders of 3+ OFFYs). In-stock orders process within 72 hours (Mon–Sat, excluding public holidays).";
  const load = () =>
    productDetailContentVersionSchema.parse({ revision: 1, content }).content.specs.items[2].body;
  expect(load()).toBe(current);
  shipping.body = "See checkout for shipping.";
  expect(load()).toBe(shipping.body);
});
