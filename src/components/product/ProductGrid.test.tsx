import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import type { Product } from "@/lib/catalog";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt, src, priority }: { alt: string; src: string; priority?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={src} data-priority={priority ? "true" : "false"} />
  ),
}));

import { ProductGrid } from "./ProductGrid";

function makeProduct(i: number): Product {
  return {
    code: `look-${i}`,
    slug: `look-${i}`,
    series: "princess-lady",
    name: { en: `LOOK ${i}`, zh: `LOOK ${i}` },
    description: { en: "", zh: "" },
    priceCents: 4590,
    currency: "USD",
    dimensions: null,
    images: [`https://cdn.shopify.com/look-${i}.jpg`],
    emotionTags: { en: [], zh: [] },
    featured: false,
    isAvailable: true,
    isUpcoming: false,
    isQuoteOnly: false,
    sortOrder: i,
  };
}

it("renders the first four above-the-fold cards without opacity-hiding Reveal and prioritizes the first two images", async () => {
  const products = Array.from({ length: 6 }, (_, i) => makeProduct(i));
  const { container } = render(await ProductGrid({ products, locale: "en" }));

  const cards = [...container.querySelectorAll(".group")];
  expect(cards).toHaveLength(6);
  // First 4 cards must NOT sit inside a .reveal opacity:0 wrapper
  for (let i = 0; i < 4; i++) {
    expect(cards[i].closest(".reveal")).toBeNull();
  }
  // Remaining below-the-fold cards keep Reveal
  for (let i = 4; i < 6; i++) {
    expect(cards[i].closest(".reveal")).not.toBeNull();
  }
  const imgs = [...container.querySelectorAll("img")];
  expect(imgs[0]).toHaveAttribute("data-priority", "true");
  expect(imgs[1]).toHaveAttribute("data-priority", "true");
  expect(imgs[2]).toHaveAttribute("data-priority", "false");
});
