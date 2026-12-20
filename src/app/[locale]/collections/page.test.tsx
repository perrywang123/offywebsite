import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import en from "../../../../messages/en.json";

/**
 * `/collections`(系列目录)metadata 测试 —— 此前没有自己的 generateMetadata,
 * canonical 继承首页 `/`,在 Google 眼里是首页的副本。
 */
const mockState = vi.hoisted(() => ({ locale: "en", seasonal: false }));

vi.mock("next-intl/server", async () => {
  const [{ createTranslator }, enModule, zhModule] = await Promise.all([
    import("next-intl"),
    import("../../../../messages/en.json"),
    import("../../../../messages/zh.json"),
  ]);
  type Messages = typeof en;
  const dictionaries: Record<"en" | "zh", Messages> = {
    en: enModule.default,
    zh: zhModule.default,
  };
  return {
    getTranslations: async (namespace: string) =>
      createTranslator({
        locale: mockState.locale,
        messages: dictionaries[mockState.locale as "en" | "zh"],
        namespace: namespace as keyof Messages,
      }),
  };
});

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/components/product/ProductGrid", () => ({ ProductGrid: () => null }));

vi.mock("@/lib/geo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/geo")>()),
  pickCountry: () => "US",
}));

vi.mock("@/server/catalog/live", () => ({
  getLiveSeriesList: async () =>
    mockState.seasonal
      ? [
          {
            slug: "limited-christmas-edition",
            name: { en: "LIMITED CHRISTMAS EDITION", zh: "LIMITED CHRISTMAS EDITION" },
            tagline: { en: "", zh: "" },
            heroImage: "https://cdn.shopify.com/season.jpg",
          },
          {
            slug: "princess-lady",
            name: { en: "Princess", zh: "公主" },
            tagline: { en: "", zh: "" },
            heroImage: "/assets/hero/hero-princess.jpg",
          },
        ]
      : [],
  getLiveProductsBySeries: async () => [],
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({
    alt,
    src,
    className,
    priority,
  }: {
    alt: string;
    src: string;
    className?: string;
    priority?: boolean;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      data-priority={String(!!priority)}
      alt={alt}
      src={typeof src === "string" ? src : ""}
      className={className}
    />
  ),
}));

import CollectionsPage, { generateMetadata } from "./page";
import SeriesPage from "./[series]/page";

const meta = () => generateMetadata({ params: Promise.resolve({ locale: "en" }) });

describe("/collections metadata · self-canonical", () => {
  it("canonical 是自己的 /collections,不是首页 /", async () => {
    const result = await meta();
    expect(result.alternates?.canonical).toBe("/collections");
  });

  it("describes both signature styles and limited editions in series metadata", async () => {
    const result = await meta();
    expect(result.title).toEqual({ absolute: "OFFY Plush Doll Collections & Series | is.offy" });
    expect(result.description).toContain("limited editions");
    expect(result.description).not.toBe(en.common.tagline);
  });
});

it("uses the standard wide overview card for the Shopify Christmas cover", async () => {
  mockState.seasonal = true;
  try {
    const { container } = render(
      await CollectionsPage({ params: Promise.resolve({ locale: "en" }) }),
    );
    const link = screen.getByRole("link", { name: /LIMITED CHRISTMAS EDITION/i });
    expect(link).toHaveAttribute("href", "/collections/limited-christmas-edition");
    const cover = within(link).getByRole("img", { name: "LIMITED CHRISTMAS EDITION" });
    expect(cover).toHaveAttribute("src", "https://cdn.shopify.com/season.jpg");
    expect(cover).toHaveClass("object-cover");
    expect(link).toHaveClass("aspect-[3250/2041]");
    expect(within(link).getByText("01")).toBeVisible();
    expect(cover).toHaveAttribute("data-priority", "true");
    expect(cover.closest(".reveal")).toBeNull();
    const next = screen.getByRole("img", { name: "Princess" });
    expect(next.closest(".reveal")).toBeTruthy();
    expect(next).toHaveAttribute("data-priority", "false");
    const ld = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!.textContent!,
    );
    expect(ld["@type"]).toBe("CollectionPage");
    expect(ld.mainEntity.numberOfItems).toBe(2);
    expect(ld.mainEntity.itemListElement).toMatchObject([
      {
        position: 1,
        name: "LIMITED CHRISTMAS EDITION",
        url: expect.stringMatching(/\/collections\/limited-christmas-edition$/),
        image: "https://cdn.shopify.com/season.jpg",
      },
      {
        position: 2,
        name: "Princess",
        url: expect.stringMatching(/\/collections\/princess-lady$/),
      },
    ]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/all looks/i);
  } finally {
    mockState.seasonal = false;
  }
});

it("uses the standard title overlay and live Shopify cover on the Christmas series page", async () => {
  mockState.seasonal = true;
  try {
    render(
      await SeriesPage({
        params: Promise.resolve({ locale: "en", series: "limited-christmas-edition" }),
      }),
    );
    const hero = screen
      .getByRole("heading", { level: 1, name: "LIMITED CHRISTMAS EDITION" })
      .closest("section")!;
    expect(within(hero).getByRole("img", { name: "LIMITED CHRISTMAS EDITION" })).toHaveAttribute(
      "src",
      "https://cdn.shopify.com/season.jpg",
    );
    expect(within(hero).getByRole("img")).toHaveClass("object-cover");
    expect(within(hero).getByText("OFFY · Series 01 · 0 Looks")).toBeVisible();
  } finally {
    mockState.seasonal = false;
  }
});

it("publishes no placeholder structured list when all series are hidden", async () => {
  const { container } = render(
    await CollectionsPage({ params: Promise.resolve({ locale: "en" }) }),
  );
  expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
  expect(screen.getByRole("link", { name: /Browse All Products/ })).toHaveAttribute(
    "href",
    "/products",
  );
});
