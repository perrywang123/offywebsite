import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import {
  defaultProductDetailContent,
  type ProductDetailContent,
} from "@/lib/product-detail-content";
import { fetchProductDetailMedia } from "@/server/shopify/product-detail-media";
import { getPublishedProductDetailContent } from "@/server/product-detail-content/store";
import { ProductDetailPhotos } from "./ProductDetailPhotos";

vi.mock("@/server/shopify/product-detail-media", () => ({ fetchProductDetailMedia: vi.fn() }));
vi.mock("@/server/product-detail-content/store", () => ({
  getPublishedProductDetailContent: vi.fn(),
}));

let detailConfig: ProductDetailContent;

beforeEach(() => {
  vi.clearAllMocks();
  detailConfig = defaultProductDetailContent();
  vi.mocked(getPublishedProductDetailContent).mockImplementation(() => detailConfig);
});

const closeup = { url: "/close-up.jpg", alt: "Fabric close-up", width: 750, height: 1000 };
const sizeGuide = {
  url: "/size-guide.jpg",
  alt: "Size and measurements",
  width: 750,
  height: 1000,
};

it("renders the size guide and keeps the separate close-up section hidden", async () => {
  vi.mocked(fetchProductDetailMedia).mockResolvedValue({ details: [closeup], guides: [sizeGuide] });

  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      {await ProductDetailPhotos({ handle: "bunny-hug", country: "US" })}
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole("button", { name: "Enlarge Size and measurements" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "The little details" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Enlarge Fabric close-up" })).toBeNull();
});

it("omits the supplemental photo section if Shopify only has close-ups", async () => {
  vi.mocked(fetchProductDetailMedia).mockResolvedValue({ details: [closeup], guides: [] });

  expect(await ProductDetailPhotos({ handle: "bunny-hug", country: "US" })).toBeNull();
});

it("hides guide images completely and skips Shopify media fetches when disabled in admin", async () => {
  detailConfig.guides.enabled = false;
  expect(await ProductDetailPhotos({ handle: "bunny-hug", country: "US" })).toBeNull();
  expect(fetchProductDetailMedia).not.toHaveBeenCalled();
});

it("renders custom admin-configured guide images for ordinary dolls and omits them when disallowed", async () => {
  detailConfig.guides.source = "custom";
  detailConfig.guides.items = [
    {
      id: "size-guide",
      image: "https://cdn.shopify.com/s/files/1/custom-size.png",
      alt: "Admin size guide",
      width: 900,
      height: 1200,
      enabled: true,
    },
    {
      id: "materials-guide",
      image: "https://cdn.shopify.com/s/files/1/custom-materials.png",
      alt: "Disabled materials guide",
      width: 900,
      height: 1200,
      enabled: false,
    },
  ];

  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      {await ProductDetailPhotos({ handle: "bunny-hug", country: "US", allowCustomGuides: true })}
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole("button", { name: "Enlarge Admin size guide" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Enlarge Disabled materials guide" })).toBeNull();
  expect(fetchProductDetailMedia).not.toHaveBeenCalled();

  // Merch / upcoming products must not show global doll size charts
  expect(
    await ProductDetailPhotos({ handle: "tote-bag", country: "US", allowCustomGuides: false }),
  ).toBeNull();
});
