import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";

/**
 * `/products`(All Looks)metadata 测试。
 *
 * 这个页面此前**没有** `generateMetadata`,于是继承 `[locale]/layout.tsx` 的
 * canonical(首页 `/`),等于向 Google 声称"我是首页的副本" —— 系列/列表页
 * 是最该被独立收录的落地页,却在索引里被合并掉。
 *
 * 页面是 async server component,metadata 里读 headers + 实时商品数据;
 * 这里把数据层与 next-intl 请求上下文换成测试替身(与首页/政策页测试同法)。
 */
const mockState = vi.hoisted(() => ({ locale: "en", count: 30 }));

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

vi.mock("@/lib/geo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/geo")>()),
  pickCountry: () => "US",
}));

vi.mock("@/server/product-priority/store", () => ({ publishedPriority: () => ["3"] }));
vi.mock("@/components/product/ProductGrid", () => ({
  ProductGrid: ({ products }: { products: { code: string }[] }) => (
    <ul>
      {products.map((p) => (
        <li key={p.code}>{p.code}</li>
      ))}
    </ul>
  ),
}));
vi.mock("@/components/layout/CategoryTabs", () => ({ CategoryTabs: () => null }));
vi.mock("@/server/catalog/live", () => ({
  getLiveProducts: async () =>
    Array.from({ length: mockState.count }, (_, i) => ({
      code: `p-${i}`,
      isAvailable: true,
      priceCents: 1000,
      shopifyProductId: "gid://shopify/Product/" + (i + 1),
    })),
  getLiveSeriesList: async () => [],
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={alt} src={typeof src === "string" ? src : ""} />
  ),
}));

import ProductsPage, { generateMetadata } from "./page";

const meta = () => generateMetadata({ params: Promise.resolve({ locale: "en" }) });

describe("/products metadata · self-canonical", () => {
  it("canonical 是自己的 /products,不是首页 /,也不带 /en 前缀", async () => {
    const result = await meta();
    expect(result.alternates?.canonical).toBe("/products");
    expect(result.alternates?.canonical).not.toBe("/");
    expect(result.alternates?.canonical).not.toBe("/en/products");
  });

  it("uses the approved buying-intent title and page-specific sharing URL", async () => {
    const result = await meta();
    expect(result.title).toEqual({ absolute: "Plush Bag Charms – Shop All OFFY Styles | is.offy" });
    expect(result.openGraph).toMatchObject({
      url: "/products",
      title: "Plush Bag Charms – Shop All OFFY Styles | is.offy",
    });
    expect(result.alternates?.languages).toEqual({ en: "/products", "x-default": "/products" });
  });
  it("describes live bag charm styles without publishing a stale fixed count", async () => {
    mockState.count = 37;
    expect((await meta()).description).toBe(
      "Explore OFFY plush bag charms across Princess, Streetwear and Dress-up styles. Find the curly-haired companion that feels like you.",
    );
    mockState.count = 30;
  });
});

it("applies the published order before rendering the complete product grid and emits CollectionPage ItemList JSON-LD", async () => {
  const { container } = render(await ProductsPage({ params: Promise.resolve({ locale: "en" }) }));
  const items = screen.getAllByRole("listitem");
  expect(items).toHaveLength(30);
  expect(items.slice(0, 4).map((li) => li.textContent)).toEqual(["p-2", "p-0", "p-1", "p-3"]);

  const scripts = [...container.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
    JSON.parse(s.textContent ?? ""),
  );
  const collection = scripts.find((s) => s["@type"] === "CollectionPage");
  expect(collection).toMatchObject({
    "@type": "CollectionPage",
    mainEntity: { "@type": "ItemList", numberOfItems: 30 },
  });
  expect(collection.mainEntity.itemListElement[0].url).toMatch(/\/products\/p-2$/);
});
