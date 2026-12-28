import { productHandleAliases } from "@/lib/catalog";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { env } from "@/lib/env";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product, Series } from "@/lib/catalog/types";
import {
  defaultProductDetailContent,
  type ProductDetailContent,
} from "@/lib/product-detail-content";
import en from "../../../../../messages/en.json";
import zh from "../../../../../messages/zh.json";
/**
 * PDP(商品详情页)· 老板优化诉求 4 的回归测试。
 *
 * 诉求:去掉图区主图下方那排**同系列其它商品**的小图(每张带常显商品名),
 * 它与页尾「More from this series」网格重复；页尾现展示完整同系列其他商品。
 *
 * 关键护栏(两条,方向相反,不能只测一头):
 *  ① 那排 `a.hscroll` 必须消失 —— 这是本次要删的;
 *  ② `ProductGallery`(本商品**自己的**图集,缩略图是 `<button>` 切图,无可见文字)
 *     必须保留 —— 若误判方向把它一起删了,主图切换能力就真丢了。
 *
 * 页面是 async server component,依赖 headers() / Shopify 数据层 / next-intl 请求
 * 上下文,故把这三样都换成测试替身(与 about、cart 页测试同法)。
 */
const mockState = vi.hoisted(() => ({ locale: "en" as "en" | "zh" }));

/**
 * 数据层替身的可切换状态(默认走下面的 CURRENT/SIBLINGS 公仔用例;
 * merch 用例在 beforeEach 里覆盖)。`requestedSeries` 记录详情页到底向数据层
 * 要了哪个系列 —— 这是"周边商品不要推荐公主系列公仔"的护栏。
 */
const pdpState = vi.hoisted(() => ({
  product: undefined as Product | null | undefined,
  shopifyUnavailable: false,
  correctedId: undefined as string | undefined,
  siblings: null as Product[] | null,
  requestedSeries: [] as string[],
  countries: [] as string[],
  detailContent: undefined as ProductDetailContent | undefined,
}));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next-intl/server", async () => {
  const [{ createTranslator }, enModule, zhModule] = await Promise.all([
    import("next-intl"),
    import("../../../../../messages/en.json"),
    import("../../../../../messages/zh.json"),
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
        messages: dictionaries[mockState.locale],
        namespace: namespace as keyof Messages,
      }),
  };
});

// 客户端子组件(AddToCartButton / StickyBuyBar)用 useTranslations;
// 上面 next-intl/server 的替身工厂又需要真的 createTranslator,所以这里只覆盖
// useTranslations,其余原样放行。
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useLocale: () => mockState.locale,
    useTranslations: (namespace: keyof typeof en) =>
      original.createTranslator({
        locale: mockState.locale,
        messages: mockState.locale === "zh" ? zh : en,
        namespace,
      }),
  };
});

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/products/lady-pearl",
  useSearchParams: () => new URLSearchParams("utm_source=meta&ad_id=123"),
  useRouter: () => router,
  notFound: () => {
    throw new Error("notFound()");
  },
  permanentRedirect: (url: string) => {
    throw new Error(`permanentRedirect(${url})`);
  },
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...rest
  }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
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

vi.mock("@/components/cart/CartProvider", () => ({
  useCart: () => ({ add: vi.fn(), lines: [], catalog: {}, catalogLoaded: true }),
}));

// 数据层与访客国家解析都换成固定值:本测试只关心"渲染出什么",不关心 Shopify。
const CURRENT: Product = {
  code: "lady-pearl",
  slug: "lady-pearl",
  series: "playful-life",
  name: { en: "LADY PEARL", zh: "珍珠小姐" },
  description: { en: "A tiny pearl.", zh: "一颗小珍珠。" },
  priceCents: 4990,
  currency: "USD",
  dimensions: null,
  // 本商品自己的图集:3 张图 → ProductGallery 必须渲染 3 个切换按钮
  images: [
    "/assets/p/lady-pearl-1.jpg",
    "/assets/p/lady-pearl-2.jpg",
    "/assets/p/lady-pearl-3.jpg",
  ],
  emotionTags: { en: [], zh: [] },
  featured: false,
  isAvailable: true,
  isUpcoming: false,
  isQuoteOnly: false,
  sortOrder: 0,
};

const SIBLINGS: Product[] = [
  "prep-school",
  "madame-wild",
  "diva",
  "glow",
  "mori",
  "extra-one",
  "extra-two",
  "extra-three",
].map((code, i) => ({
  ...CURRENT,
  code,
  slug: code,
  name: { en: code.toUpperCase(), zh: code },
  images: [`/assets/p/${code}-1.jpg`],
  sortOrder: i + 1,
}));

const SERIES: Series[] = [
  {
    slug: "playful-life",
    name: { en: "Playful Life", zh: "趣味生活系列" },
    tagline: { en: "x", zh: "x" },
    heroImage: "/assets/hero/hero-dressup.jpg",
  },
];

vi.mock("@/server/catalog/live", () => ({
  getLiveProductByCode: async (_code: string, country: string) => {
    pdpState.countries.push(country);
    if (_code === "guardian-angel" && pdpState.correctedId)
      return { ...CURRENT, code: _code, shopifyProductId: pdpState.correctedId };
    if (pdpState.shopifyUnavailable) throw new Error("Storefront unavailable");
    return pdpState.product === null ? undefined : (pdpState.product ?? CURRENT);
  },
  getLiveProductsBySeries: async (slug: string) => {
    pdpState.requestedSeries.push(slug);
    return pdpState.siblings ?? SIBLINGS;
  },
  getLiveSeriesList: async () => SERIES,
}));

vi.mock("@/components/marketing/MetaTracking", () => ({
  MetaProductView: () => <div data-testid="meta-product-view" />,
}));

vi.mock("@/lib/geo", () => ({
  pickCountry: () => "US",
}));

vi.mock("@/components/product/ProductBuyerPhotos", () => ({ ProductBuyerPhotos: () => null }));
vi.mock("@/components/product/ProductDetailPhotos", () => ({
  ProductDetailPhotos: () => <section aria-label="Product specifications" />,
}));
vi.mock("@/components/product/ProductGiftOffers", () => ({ ProductGiftOffers: () => null }));
vi.mock("@/server/product-detail-content/store", () => ({
  getPublishedProductDetailContent: () => pdpState.detailContent ?? defaultProductDetailContent(),
}));

import ProductDetailPage, { generateMetadata } from "./page";

beforeEach(() => {
  pdpState.requestedSeries = [];
  pdpState.countries = [];
  pdpState.detailContent = undefined;
});

afterEach(() => {
  pdpState.correctedId = undefined;
  pdpState.product = undefined;
  pdpState.shopifyUnavailable = false;
  pdpState.siblings = null;
  pdpState.detailContent = undefined;
  router.refresh.mockReset();
});

async function renderPdp(locale: "en" | "zh" = "en", code: string = CURRENT.code) {
  mockState.locale = locale;
  const ui = await ProductDetailPage({ params: Promise.resolve({ locale, code }) });
  return render(ui);
}

it("publishes one Shopify product view for a resolved ad landing and respects disabled tracking", async () => {
  const publish = vi.fn();
  const original = { ...env };
  const view = {
    id: "gid://shopify/Product/1",
    variantId: "gid://shopify/ProductVariant/1",
    vendor: "OFFY",
    variantTitle: "Default Title",
    title: "LADY PEARL",
    price: { amount: "49.90", currencyCode: "USD" },
    quantity: 1,
  } as const;
  pdpState.product = { ...CURRENT, shopifyView: view };
  vi.stubGlobal("Shopify", { analytics: { publish } });
  try {
    Object.assign(env, {
      SHOPIFY_ANALYTICS_SHOP_ID: "123",
      SHOPIFY_STORE_DOMAIN: "test.myshopify.com",
      KOL_ACCOUNTING_MODE: "offy",
      META_TRACKING_ENABLED: "false",
    });
    (await renderPdp()).unmount();
    expect(publish).not.toHaveBeenCalled();
    env.KOL_ACCOUNTING_MODE = "collabs";
    const page = await renderPdp();
    page.rerender(
      await ProductDetailPage({ params: Promise.resolve({ locale: "en", code: CURRENT.code }) }),
    );
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith("product_viewed", { products: [view] });
  } finally {
    Object.assign(env, original);
    vi.unstubAllGlobals();
  }
});

it("shows the Pre-order notice with both desktop and mobile purchase actions", async () => {
  pdpState.product = {
    ...CURRENT,
    shopifyVariantId: "gid://shopify/ProductVariant/123",
    purchaseStatus: { kind: "restocking" },
  };
  await renderPdp();
  expect(screen.getAllByText("Pre-order")).toHaveLength(2);
  const mobile = within(screen.getByTestId("pdp-buybar"));
  expect(mobile.getByText("May take longer to ship")).toBeVisible();
  expect(mobile.getByRole("button", { name: "Buy Now" })).toBeEnabled();
  expect(screen.getAllByRole("button", { name: "Add to Bag" })).toHaveLength(2);
});

it("renders the Shopify calendar date in both desktop and mobile purchase areas", async () => {
  pdpState.product = {
    ...CURRENT,
    shopifyVariantId: "gid://shopify/ProductVariant/123",
    purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" },
  };
  await renderPdp();
  expect(screen.getAllByText("Expected to ship Dec 30, 2026")).toHaveLength(2);
});

it("shows a sold-out notice in both purchase areas when a product is on hold", async () => {
  pdpState.product = { ...CURRENT, isAvailable: false, purchaseStatus: { kind: "on-hold" } };
  await renderPdp();
  expect(screen.getByRole("heading", { name: CURRENT.name.en, level: 1 })).toBeInTheDocument();
  expect(screen.getAllByText("Sold out")).toHaveLength(2);
  expect(screen.getAllByText("No restock planned at this time.")).toHaveLength(2);
  expect(
    screen.queryByRole("button", { name: /add to bag|buy now|sold out/i }),
  ).not.toBeInTheDocument();
});

describe("PDP · 同系列小图条已移除(诉求 4)", () => {
  it("presents the introduction and remaining description together without a disclosure", async () => {
    pdpState.product = {
      ...CURRENT,
      descriptionBlocks: {
        en: [
          { text: "A tiny pearl.", bold: true },
          { text: "Hand-finished with a small bow.", bold: false },
          {
            text: "*Outfit is securely attached to OFFY. Glasses come unattached for DIY styling.",
            bold: false,
          },
        ],
        zh: [],
      },
    };
    await renderPdp();
    const introduction = screen.getByText("A tiny pearl.");
    const description = screen.getByText("Hand-finished with a small bow.");
    expect(introduction).toBeVisible();
    expect(description).toBeVisible();
    expect(introduction.nextElementSibling).toBe(description);
    expect(introduction.closest("details")).toBeNull();
    expect(description.parentElement?.nextElementSibling).toBe(
      screen.getByRole("region", { name: "Product specifications" }),
    );
    expect(screen.queryByText("Full description")).toBeNull();
    expect(screen.getByText("Securely attached")).toBeVisible();
    expect(screen.getByText("Unattached for DIY styling")).toBeVisible();
    expect(screen.queryByText(/Outfit is securely attached to OFFY/)).toBeNull();
  });

  it("shows a single Shopify paragraph without a redundant disclosure or styling claims", async () => {
    await renderPdp();
    expect(screen.getByText("A tiny pearl.")).toBeVisible();
    expect(screen.queryByText("Full description")).toBeNull();
    expect(screen.queryByText("Securely attached")).toBeNull();
  });

  it.each([
    ["*The outfit and glasses are securely attached to OFFY.", true],
    ["*Outfit and glasses are securely attached to OFFY and are not removable.", true],
    ["*Outfit is securely attached to OFFY and is not removable", false],
  ])("shows Shopify attachment facts in the styling area for %s", async (note, hasGlasses) => {
    const shoeNote = "The outfit is fixed in place, while the shoes are removable.";
    pdpState.product = {
      ...CURRENT,
      descriptionBlocks: {
        en: [
          { text: "Effortless off-duty ease in pure essentials.", bold: true },
          { text: note, bold: false },
          { text: shoeNote, bold: false },
        ],
        zh: [],
      },
    };
    await renderPdp();
    const outfit = screen.getByText("Outfit", { selector: "dt" });
    expect(outfit.nextElementSibling).toHaveTextContent("Securely attached");
    const glasses = screen.queryByText("Glasses", { selector: "dt" });
    if (hasGlasses) {
      expect(glasses?.nextElementSibling).toHaveTextContent("Securely attached");
      expect(glasses?.closest("dl")).toBe(outfit.closest("dl"));
    } else {
      expect(glasses).toBeNull();
    }
    expect(screen.queryByText(note)).toBeNull();
    expect(screen.getByText(shoeNote)).toBeVisible();
  });

  it("图区里不再有 `.hscroll` 横滑条(那排带商品名的同系列小图)", async () => {
    const { container } = await renderPdp();
    expect(container.querySelectorAll("a.hscroll")).toHaveLength(0);
    expect(container.querySelectorAll(".hscroll a")).toHaveLength(0);
  });

  it("同系列商品名不再出现在图区小图条里(页尾 More 网格仍保留)", async () => {
    const { container } = await renderPdp();
    // 页尾网格:每款一张卡,名字是 <p>,链接是裸 <a>(不带 .hscroll)
    const moreLinks = [...container.querySelectorAll(`a[href="/products/prep-school"]`)];
    expect(moreLinks.length).toBeGreaterThan(0);
    // 图区那条每条都是 `a.hscroll` 的子元素(<span> 里嵌 <img>),已随该容器一起消失
    for (const link of moreLinks) {
      expect(link.closest(".hscroll")).toBeNull();
    }
  });

  it("本商品自己的图集(ProductGallery)不受影响:3 张图 = 3 个切换按钮,可切主图", async () => {
    const { container } = await renderPdp();
    // 图集缩略图是按钮(切同一件商品的不同图),不是链接
    const galleryButtons = [...container.querySelectorAll('button[aria-label^="LADY PEARL "]')];
    expect(galleryButtons).toHaveLength(CURRENT.images.length);
    expect(galleryButtons[0]).toHaveAttribute("aria-current", "true");
    // 主图当前是 images[0]
    expect(screen.getByAltText("LADY PEARL – OFFY plush bag charm")).toHaveAttribute(
      "src",
      CURRENT.images[0],
    );
  });

  it("shows every same-series product beyond six in the original response order", async () => {
    const { container } = await renderPdp();
    const grid = container.querySelector("section.mt-10 .grid, section.mt-10 .md\\:mt-20 .grid");
    expect(grid).not.toBeNull();
    const cards = [...(grid?.querySelectorAll("a[href^='/products/']") ?? [])];
    expect(cards).toHaveLength(SIBLINGS.length);
    expect(cards.map((a) => a.getAttribute("href"))).toEqual(
      SIBLINGS.map((p) => `/products/${p.code}`),
    );
  });

  it("excludes the current product while retaining every other series member", async () => {
    pdpState.siblings = [SIBLINGS[0], CURRENT, ...SIBLINGS.slice(1)];
    const { container } = await renderPdp();
    const section = screen.getByRole("heading", { name: en.product.related }).closest("section")!;
    expect(section.querySelectorAll("a")).toHaveLength(SIBLINGS.length);
    expect(section.querySelector(`a[href="/products/${CURRENT.code}"]`)).toBeNull();
    expect(container.querySelectorAll('button[aria-label^="LADY PEARL "]')).toHaveLength(
      CURRENT.images.length,
    );
  });

  it.each([
    { label: "empty", products: [] },
    { label: "current only", products: [CURRENT] },
  ])("omits recommendations when no other product remains: $label", async ({ products }) => {
    pdpState.siblings = products;
    await renderPdp();
    expect(screen.queryByRole("heading", { name: en.product.related })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "LADY PEARL" })).toBeVisible();
  });

  it("uses the series name in the breadcrumb without repeating it above the product name", async () => {
    await renderPdp();
    expect(screen.getByRole("heading", { level: 1, name: "LADY PEARL" })).toBeInTheDocument();
    const seriesLink = screen.getByRole("link", { name: "Playful Life" });
    expect(seriesLink).toHaveAttribute("href", "/collections/playful-life");
    expect(screen.getAllByText("Playful Life")).toEqual([seriesLink]);
  });
});

/**
 * merch(贴纸 / 帆布包等**不属于任何系列**的周边)—— 老板 2026-10 决策:
 * 它们只在 All Looks 出现、排在最后,series 用哨兵值 "merch"。
 *
 * 这里守两件事:
 *  ① 面包屑要显示 merch 的展示名,而不是原始 slug / 也不是公主系列;
 *  ② 「More from this series」只能拿到其它周边(数据层按 "merch" 查),并且
 *     面包屑不能给出 /collections/merch 这个 404 死链。
 */
const MERCH: Product = {
  ...CURRENT,
  code: "offy-sticker-sheet",
  slug: "offy-sticker-sheet",
  series: "merch",
  name: { en: "BUY ANY OFFY, GET A FREE STICKER", zh: "买任意 OFFY 送贴纸" },
  images: ["/assets/p/sticker-1.jpg"],
  priceCents: 100,
};

const MERCH_SIBLINGS: Product[] = [
  {
    ...MERCH,
    code: "offy-tote-bag",
    slug: "offy-tote-bag",
    name: { en: "BUY 3 OFFY, GET A FREE TOTE BAG", zh: "买 3 件 OFFY 送帆布包" },
    images: ["/assets/p/tote-1.jpg"],
  },
];

describe("PDP · 周边商品(series = merch)", () => {
  beforeEach(() => {
    pdpState.product = MERCH;
    pdpState.siblings = MERCH_SIBLINGS;
  });

  it("面包屑显示 merch 的展示名,而不是裸 slug 或公主系列", async () => {
    await renderPdp();
    expect(screen.getAllByText("Goods").length).toBeGreaterThan(0);
    expect(screen.queryByText("Princess Lady")).toBeNull();
    expect(screen.queryByText("merch")).toBeNull();
  });

  it("中文站显示 merch 的中文展示名", async () => {
    await renderPdp("zh");
    expect(screen.getAllByText("周边").length).toBeGreaterThan(0);
    expect(screen.queryByText("merch")).toBeNull();
  });

  it("面包屑不给 /collections/merch 死链(该路由不存在,会 404)", async () => {
    const { container } = await renderPdp();
    expect(container.querySelector('a[href="/collections/merch"]')).toBeNull();
    // 商品列表入口仍在
    expect(screen.getByRole("link", { name: /Shop/ })).toHaveAttribute("href", "/products");
  });

  it("「More from this series」按 merch 去取,只推荐其它周边、不推荐公仔", async () => {
    const { container } = await renderPdp();
    expect(pdpState.requestedSeries).toEqual(["merch"]);
    expect(container.querySelector('a[href="/products/offy-tote-bag"]')).not.toBeNull();
    // 公主系列的 12 款公仔一个都不该出现在这个页面上
    expect(container.querySelector('a[href="/products/swan-princess"]')).toBeNull();
    expect(container.querySelector('a[href="/products/prep-school"]')).toBeNull();
  });
});

/**
 * 第 2 批 SEO · 商品页的结构化数据。
 *
 * 两个硬要求:
 *  ① `offers.price` / `priceCurrency` 必须来自本页渲染用的 `product`(访客市场
 *     币种),而不是写死 USD —— 否则英国访客看到 £37.90、Google 却读到 49.90 USD;
 *  ② 面包屑每级都是绝对 URL,且 merch 没有系列页时不得伪造 `/collections/merch`。
 */
const SITE_URL = env.SITE_URL.replace(/\/+$/, "");

function jsonLdBlocks(container: HTMLElement): Array<Record<string, unknown>> {
  return [...container.querySelectorAll('script[type="application/ld+json"]')].map(
    (script) => JSON.parse(script.textContent ?? "") as Record<string, unknown>,
  );
}

function jsonLdOfType(container: HTMLElement, type: string): Record<string, unknown> {
  const block = jsonLdBlocks(container).find((item) => item["@type"] === type);
  if (!block) throw new Error(`页面没有输出 ${type} JSON-LD`);
  return block;
}

describe("PDP · JSON-LD(Product + BreadcrumbList)", () => {
  it("Product 的 name/description/image/sku/brand/offers 均为真实商品数据", async () => {
    pdpState.product = { ...CURRENT, skuCode: "OFFY-LP-01" };
    const { container } = await renderPdp();
    const ld = jsonLdOfType(container, "Product");

    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      name: "LADY PEARL",
      description: "A tiny pearl.",
      sku: "OFFY-LP-01",
      brand: { "@type": "Brand", name: "is.offy" },
    });
    expect(ld.offers).not.toHaveProperty("shippingDetails");
    expect(ld.image).toEqual(CURRENT.images.map((image) => `${SITE_URL}${image}`));
    expect(ld.offers).toMatchObject({
      "@type": "Offer",
      url: `${SITE_URL}/products/lady-pearl`,
      price: "49.90",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@id": `${SITE_URL}/#organization` },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
        merchantReturnLink: `${SITE_URL}/policies/returns`,
      },
    });
  });

  it("offers.price / priceCurrency 与页面可见价格一致(USD)", async () => {
    const { container } = await renderPdp();
    const offers = jsonLdOfType(container, "Product").offers as Record<string, unknown>;

    // 页面上可见的价格由同一个 product.priceCents / product.currency 格式化而来
    expect(screen.getAllByText("$49.90").length).toBeGreaterThan(0);
    expect(offers.price).toBe("49.90");
    expect(offers.priceCurrency).toBe("USD");
  });

  it("换市场币种时跟着变:GBP 37.90 的页面,JSON-LD 也是 GBP 37.90(不是硬编码 USD)", async () => {
    pdpState.product = { ...CURRENT, priceCents: 3790, currency: "GBP" };
    const { container } = await renderPdp();
    const offers = jsonLdOfType(container, "Product").offers as Record<string, unknown>;

    expect(screen.getAllByText("£37.90").length).toBeGreaterThan(0);
    expect(offers.price).toBe("37.90");
    expect(offers.priceCurrency).toBe("GBP");
  });

  it("售罄商品输出 OutOfStock", async () => {
    pdpState.product = { ...CURRENT, isAvailable: false };
    const { container } = await renderPdp();
    const offers = jsonLdOfType(container, "Product").offers as Record<string, unknown>;

    expect(offers.availability).toBe("https://schema.org/OutOfStock");
  });

  it("面包屑:Home > Shop > 系列 > 商品,position 从 1 开始、item 全绝对 URL", async () => {
    const { container } = await renderPdp();
    const ld = jsonLdOfType(container, "BreadcrumbList");

    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${SITE_URL}/products` },
      {
        "@type": "ListItem",
        position: 3,
        name: "Playful Life",
        item: `${SITE_URL}/collections/playful-life`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: "LADY PEARL",
        item: `${SITE_URL}/products/lady-pearl`,
      },
    ]);
  });

  it("merch 商品没有系列页:面包屑只有 3 级,不输出 /collections/merch", async () => {
    pdpState.product = MERCH;
    pdpState.siblings = MERCH_SIBLINGS;
    const { container } = await renderPdp();
    const ld = jsonLdOfType(container, "BreadcrumbList");
    const elements = ld.itemListElement as Array<Record<string, unknown>>;

    expect(elements.map((element) => element.name)).toEqual([
      "Home",
      "Shop",
      "BUY ANY OFFY, GET A FREE STICKER",
    ]);
    expect(elements.map((element) => element.position)).toEqual([1, 2, 3]);
    expect(JSON.stringify(elements)).not.toContain("/collections/merch");
  });
});

describe("PDP Shopify SEO metadata", () => {
  it("uses merchant SEO for head/OG while the visible product and offer remain live", async () => {
    pdpState.product = {
      ...CURRENT,
      seo: { title: "Editorial SEO | is.offy", description: "Search summary" },
    };
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "en", code: CURRENT.code }),
    });
    expect(meta.title).toEqual({ absolute: "Editorial SEO | is.offy" });
    expect(meta.description).toBe("Search summary");
    expect(meta.openGraph).toMatchObject({
      title: "Editorial SEO | is.offy",
      url: `/products/${CURRENT.code}`,
    });
    const { container } = render(
      await ProductDetailPage({ params: Promise.resolve({ locale: "en", code: CURRENT.code }) }),
    );
    const product = [...container.querySelectorAll('script[type="application/ld+json"]')]
      .map((x) => JSON.parse(x.textContent!))
      .find((x) => x["@type"] === "Product");
    expect(product.name).toBe(CURRENT.name.en);
    expect(product.offers).toMatchObject({ price: "49.90", priceCurrency: "USD" });
  });
});

describe("scheduled product details", () => {
  const releaseAt = "2090-11-26T08:00:00+08:00";
  const pastReleaseAt = "2020-11-25T00:00:00Z";
  const scheduled: Product = {
    ...CURRENT,
    code: "snow-white",
    slug: "snow-white",
    name: { en: "SNOW WHITE", zh: "SNOW WHITE" },
    description: { en: "A winter look.", zh: "冬日造型。" },
    images: ["/assets/p/snow-white-1.jpg", "/assets/p/snow-white-2.jpg"],
    shopifyVariantId: "gid://shopify/ProductVariant/1",
    isUpcoming: true,
    isAvailable: false,
    releaseAt,
  };

  const titledLaunch = {
    ...scheduled,
    name: { en: "SNOW WHITE — DROPS NOV 25 AT 7 PM ET", zh: "SNOW WHITE" },
    descriptionBlocks: {
      en: [
        { text: "A winter look.", bold: false },
        { text: "RELEASE DATE: NOVEMBER 25, 2090", bold: true },
        { text: "7 PM ET / 4 PM PT / 12 AM GMT", bold: false },
        { text: "Limited to 40 pieces worldwide", bold: true },
        {
          text: "Available for preview now. Orders open at the official release time.",
          bold: false,
        },
        { text: "Release date: club launch details announced separately.", bold: false },
      ],
      zh: [],
    },
  };

  it("shows Shopify gallery and product details while withholding purchase before release", async () => {
    pdpState.product = { ...scheduled, isAvailable: true };

    const { container } = await renderPdp("en", scheduled.code);

    expect(screen.getByRole("heading", { name: scheduled.name.en })).toBeVisible();
    expect(screen.getByText(scheduled.description.en)).toBeVisible();
    expect(screen.getByRole("link", { name: "Playful Life" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Product specifications" })).toBeVisible();
    expect(screen.getByAltText("SNOW WHITE – OFFY plush bag charm")).toHaveAttribute(
      "src",
      scheduled.images[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "SNOW WHITE 2" }));
    expect(screen.getByAltText("SNOW WHITE – OFFY plush bag charm view 2")).toHaveAttribute(
      "src",
      scheduled.images[1],
    );
    expect(container.querySelector("time")).toHaveAttribute("datetime", "2090-11-26T00:00:00.000Z");
    expect(screen.getByRole("timer")).toBeVisible();
    expect(screen.queryByTestId("pdp-buybar")).toBeNull();
    expect(screen.queryByRole("button", { name: /add to bag|buy now/i })).toBeNull();
    expect(screen.queryByText("$49.90")).toBeNull();
    expect(screen.queryByTestId("meta-product-view")).toBeNull();
    expect(JSON.stringify(jsonLdBlocks(container))).not.toContain('"offers"');
  });

  it("shows the authoritative release once and preserves non-schedule Shopify copy", async () => {
    pdpState.product = titledLaunch;
    const { container } = await renderPdp("en", scheduled.code);

    expect(screen.getByRole("heading", { name: "SNOW WHITE", level: 1 })).toBeVisible();
    expect(container.querySelector("time")).toHaveTextContent(/Nov 25, 2090 · 7:00\s*PM EST/);
    expect(screen.getByText("A winter look.")).toBeVisible();
    expect(screen.getByText("Limited to 40 pieces worldwide")).toBeVisible();
    expect(
      screen.getByText("Release date: club launch details announced separately."),
    ).toBeVisible();
    expect(screen.queryByText("RELEASE DATE: NOVEMBER 25, 2090")).toBeNull();
    expect(screen.queryByText("7 PM ET / 4 PM PT / 12 AM GMT")).toBeNull();
    expect(screen.queryByText(/^Available for preview now\./)).toBeNull();
  });

  it("preserves the Shopify title and description for an ordinary product or an unannounced date", async () => {
    pdpState.product = { ...titledLaunch, releaseAt: null };
    const { rerender } = await renderPdp("en", scheduled.code);
    expect(screen.getByRole("heading", { name: titledLaunch.name.en, level: 1 })).toBeVisible();
    expect(screen.getByText("RELEASE DATE: NOVEMBER 25, 2090")).toBeVisible();
    expect(screen.getByText("Release date to be announced")).toBeVisible();

    pdpState.product = { ...titledLaunch, isUpcoming: false, isAvailable: true };
    rerender(
      await ProductDetailPage({ params: Promise.resolve({ locale: "en", code: scheduled.code }) }),
    );
    expect(screen.getByRole("heading", { name: titledLaunch.name.en, level: 1 })).toBeVisible();
    expect(screen.getByText("RELEASE DATE: NOVEMBER 25, 2090")).toBeVisible();
    expect(screen.getByText("7 PM ET / 4 PM PT / 12 AM GMT")).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Buy Now" }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("keeps the gallery and shows a retry when Shopify has not made the product available at release", async () => {
    pdpState.product = { ...scheduled, releaseAt: pastReleaseAt };

    await renderPdp("en", scheduled.code);

    expect(screen.getByRole("heading", { name: scheduled.name.en })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Currently unavailable");
    expect(screen.queryByRole("timer")).toBeNull();
    expect(screen.queryByRole("button", { name: /add to bag|buy now/i })).toBeNull();
    const retry = screen.getByRole("button", { name: "Check availability" });
    expect(router.refresh).not.toHaveBeenCalled();
    fireEvent.click(retry);
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("does not show merchandise as a same-series recommendation for an unassigned preview", async () => {
    pdpState.product = { ...scheduled, series: "merch" };
    pdpState.siblings = [{ ...CURRENT, code: "offy-tote", series: "merch" }];

    await renderPdp("en", scheduled.code);

    expect(screen.getByRole("heading", { name: scheduled.name.en })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "More from this series" })).toBeNull();
    expect(screen.queryByText("Goods")).toBeNull();
  });

  it("switches to verified market commerce on the same route while preserving the selected image", async () => {
    pdpState.product = { ...scheduled, releaseAt: pastReleaseAt };
    const { container, rerender } = await renderPdp("en", scheduled.code);
    fireEvent.click(screen.getByRole("button", { name: "SNOW WHITE 2" }));

    pdpState.product = {
      ...scheduled,
      releaseAt: pastReleaseAt,
      isUpcoming: false,
      isAvailable: true,
      currency: "GBP",
      priceCents: 3790,
    };
    rerender(
      await ProductDetailPage({ params: Promise.resolve({ locale: "en", code: scheduled.code }) }),
    );

    expect(screen.queryByRole("button", { name: "Check availability" })).toBeNull();
    expect(screen.getByAltText("SNOW WHITE – OFFY plush bag charm view 2")).toHaveAttribute(
      "src",
      scheduled.images[1],
    );
    expect(screen.getAllByRole("button", { name: "Buy Now" })[0]).toBeEnabled();
    expect(screen.getAllByText("£37.90")).toHaveLength(2);
    expect(jsonLdOfType(container, "Product").offers).toMatchObject({
      priceCurrency: "GBP",
      availability: "https://schema.org/InStock",
    });
  });

  it("keeps the product closed when Shopify's release date is unannounced", async () => {
    pdpState.product = { ...scheduled, releaseAt: null };

    const { container } = await renderPdp("en", scheduled.code);

    expect(screen.getByText("Release date to be announced")).toBeVisible();
    expect(container.querySelector("time")).toBeNull();
    expect(screen.queryByRole("button", { name: /add to bag|buy now/i })).toBeNull();
  });

  it("returns the regular missing-product surface when the storefront confirms absence", async () => {
    pdpState.product = null;

    await expect(renderPdp("en", scheduled.code)).rejects.toThrow("notFound()");
  });

  it("offers a branded retry when the storefront cannot supply fresh product data", async () => {
    pdpState.shopifyUnavailable = true;

    await renderPdp("en", scheduled.code);

    expect(screen.getByRole("heading", { name: "This look is taking a moment." })).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

describe("PDP · in-stock estimated delivery notice (Plan A1)", () => {
  const IN_STOCK: Product = {
    ...CURRENT,
    code: "mint-breeze",
    slug: "mint-breeze",
    name: { en: "MINT BREEZE", zh: "MINT BREEZE" },
    shopifyVariantId: "gid://shopify/ProductVariant/123",
    isAvailable: true,
    isUpcoming: false,
    isQuoteOnly: false,
  };

  it.each([
    "* Estimated delivery within 10–15 calendar days of placing your order.",
    "*Estimated delivery within 10–15 calendar days of placing your order.",
  ])(
    "shows the Plan A1 In stock delivery notice once in the decision area and strips %s from description",
    async (deliveryLine) => {
      pdpState.product = {
        ...IN_STOCK,
        descriptionBlocks: {
          en: [
            { text: deliveryLine, bold: false },
            { text: "Wrapped in a soft open-knit mint dress.", bold: false },
            {
              text: "*Outfit is securely attached to OFFY. Glasses come unattached for DIY styling.",
              bold: false,
            },
          ],
          zh: [],
        },
      };
      const { container } = await renderPdp("en", IN_STOCK.code);

      const notice = container.querySelector("[data-product-delivery]");
      expect(notice).not.toBeNull();
      expect(screen.getAllByText("In stock")).toHaveLength(1);
      expect(
        within(notice as HTMLElement).getByText("10–20 business days after dispatch"),
      ).toBeVisible();
      expect(within(notice as HTMLElement).getByText("Estimated delivery")).toBeInTheDocument();
      expect(within(notice as HTMLElement).getByText("Est. delivery")).toBeInTheDocument();

      // Must NOT duplicate in the mobile sticky buy bar
      const stickyBar = screen.getByTestId("pdp-buybar");
      expect(within(stickyBar).queryByText("In stock")).toBeNull();
      expect(within(stickyBar).queryByText("10–20 business days after dispatch")).toBeNull();
      expect(container.textContent).not.toContain("10–15 calendar days");

      // Standalone delivery paragraph removed; story & styling preserved
      expect(screen.queryByText(deliveryLine)).toBeNull();
      expect(screen.getByText("Wrapped in a soft open-knit mint dress.")).toBeVisible();
      expect(screen.getByText("Securely attached")).toBeVisible();
      expect(screen.getByText("Unattached for DIY styling")).toBeVisible();
    },
  );

  it("prefers Shopify custom.estimated_delivery metafield over description copy and removes duplicate description line", async () => {
    pdpState.product = {
      ...IN_STOCK,
      estimatedDelivery: "7–10 business days",
      descriptionBlocks: {
        en: [
          {
            text: "* Estimated delivery within 10–15 calendar days of placing your order.",
            bold: false,
          },
          { text: "Wrapped in a soft open-knit mint dress.", bold: false },
        ],
        zh: [],
      },
    };
    const { container } = await renderPdp("en", IN_STOCK.code);

    const notice = container.querySelector("[data-product-delivery]") as HTMLElement;
    expect(notice).not.toBeNull();
    expect(within(notice).getByText("In stock")).toBeVisible();
    expect(within(notice).getByText("7–10 business days")).toBeVisible();
    expect(screen.queryByText(/10–15 calendar days/)).toBeNull();
    expect(screen.getByText("Wrapped in a soft open-knit mint dress.")).toBeVisible();
  });

  it("omits the In stock notice on Pre-order, on-hold, sold-out, Coming Soon, quote-only, and missing-variant products", async () => {
    const deliveryBlock = {
      text: "* Estimated delivery within 10–15 calendar days of placing your order.",
      bold: false,
    };
    const cases: Array<[string, Partial<Product>]> = [
      ["Pre-order", { purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" } }],
      ["on hold", { isAvailable: false, purchaseStatus: { kind: "on-hold" } }],
      ["sold out", { isAvailable: false }],
      ["Coming Soon", { isUpcoming: true, isAvailable: false, releaseAt: null }],
      ["quote-only", { isQuoteOnly: true }],
      ["no variant", { shopifyVariantId: undefined }],
    ];

    for (const [label, overrides] of cases) {
      pdpState.product = {
        ...IN_STOCK,
        estimatedDelivery: "10–15 calendar days",
        descriptionBlocks: { en: [deliveryBlock, { text: "Story copy.", bold: false }], zh: [] },
        ...overrides,
      };
      const { container, unmount } = await renderPdp("en", IN_STOCK.code);
      expect(container.querySelector("[data-product-delivery]"), label).toBeNull();
      expect(screen.queryByText("In stock"), label).toBeNull();
      // Must NOT silently strip Shopify description copy when notice is not rendered
      expect(screen.getByText(deliveryBlock.text), label).toBeVisible();
      unmount();
    }
  });

  it("preserves mixed delivery paragraphs intact and omits the notice when no clean window exists", async () => {
    const mixed =
      "* Estimated delivery within 10–15 calendar days of placing your order. Ships in a collector box.";
    pdpState.product = {
      ...IN_STOCK,
      descriptionBlocks: { en: [{ text: mixed, bold: false }], zh: [] },
    };
    const { container } = await renderPdp("en", IN_STOCK.code);
    expect(container.querySelector("[data-product-delivery]")).toBeNull();
    expect(screen.getByText(mixed)).toBeVisible();
  });

  it("sets noindex, follow on untitled-* draft handles while keeping the page accessible", async () => {
    pdpState.product = {
      ...IN_STOCK,
      code: "untitled-nov-22-at-12-31-am",
      slug: "untitled-nov-22-at-12-31-am",
      series: "merch",
      name: { en: "FREE OFFY GLASSES | Creator Exclusive Gift", zh: "" },
    };
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "en", code: "untitled-nov-22-at-12-31-am" }),
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it("renders crawlable native HTML details, sizing, and shipping links on ordinary doll PDPs", async () => {
    pdpState.product = IN_STOCK;
    const { container } = await renderPdp("en", IN_STOCK.code);
    const details = container.querySelector("details[data-product-specs]");
    expect(details).not.toBeNull();
    expect(details?.hasAttribute("open")).toBe(false);
    expect(details?.textContent).toContain("18 cm");
    expect(details?.textContent).toContain("$15 USD");
    expect(details?.textContent).toContain("US rates depend on order value");
    expect(details?.textContent).not.toContain("3+ OFFYs");
    expect(details?.querySelector('a[href="/faq"]')).not.toBeNull();
    expect(details?.querySelector('a[href="/policies/returns"]')).not.toBeNull();
  });

  it("supports hiding or default-expanding the specs block and rendering custom admin entries", async () => {
    pdpState.product = IN_STOCK;

    const hidden = defaultProductDetailContent();
    hidden.specs.display = "hidden";
    pdpState.detailContent = hidden;
    const hiddenView = await renderPdp("en", IN_STOCK.code);
    expect(hiddenView.container.querySelector("details[data-product-specs]")).toBeNull();
    hiddenView.unmount();

    const expanded = defaultProductDetailContent();
    expanded.specs.display = "expanded";
    expanded.specs.heading = "Care & shipping";
    expanded.specs.items = [
      {
        id: "care",
        label: "Care",
        body: "Spot clean only.",
        linkLabel: "Care guide",
        linkHref: "https://isoffy.com/faq",
        enabled: true,
      },
      {
        id: "hidden-item",
        label: "Hidden",
        body: "Should not appear.",
        linkLabel: "",
        linkHref: "",
        enabled: false,
      },
    ];
    pdpState.detailContent = expanded;
    const expandedView = await renderPdp("en", IN_STOCK.code);
    const details = expandedView.container.querySelector("details[data-product-specs]");
    expect(details).not.toBeNull();
    expect(details?.hasAttribute("open")).toBe(true);
    expect(details?.querySelector("summary")?.textContent).toContain("Care & shipping");
    expect(details?.textContent).toContain("Spot clean only.");
    expect(details?.textContent).not.toContain("Should not appear.");
    const extLink = details?.querySelector('a[href="https://isoffy.com/faq"]');
    expect(extLink?.getAttribute("target")).toBe("_blank");
  });

  it("emits BackOrder JSON-LD on purchasable restocking products and BreadcrumbList on order gift PDPs", async () => {
    pdpState.product = {
      ...IN_STOCK,
      purchaseStatus: { kind: "restocking", expectedShipDate: "2027-01-07" },
    };
    const { container, unmount } = await renderPdp("en", IN_STOCK.code);
    expect(jsonLdOfType(container, "Product").offers).toMatchObject({
      availability: "https://schema.org/BackOrder",
      availabilityStarts: "2027-01-07",
    });
    unmount();

    pdpState.product = {
      ...CURRENT,
      code: "swan-princess",
      slug: "swan-princess",
      name: { en: "SWAN QUEEN", zh: "SWAN QUEEN" },
      shopifyVariantId: "gid://shopify/ProductVariant/999",
    };
    const giftView = await renderPdp("en", "swan-princess");
    expect(jsonLdOfType(giftView.container, "BreadcrumbList")).toMatchObject({
      "@type": "BreadcrumbList",
    });
  });
});

vi.mock("@/server/series-navigation/product-order", () => ({
  publishedOrder: (id: string) => (id === "gid://shopify/Collection/9" ? ["3", "1"] : []),
}));
it("uses a verified source collection for overlapping products and excludes the current member", async () => {
  const gid = "gid://shopify/Collection/9";
  SERIES.push({ ...SERIES[0], slug: "winter", shopifyCollectionId: gid });
  try {
    pdpState.product = { ...CURRENT, shopifyCollectionIds: [gid] };
    pdpState.siblings = [1, 2, 3].map((n) => ({
      ...CURRENT,
      code: String(n),
      shopifyProductId: "gid://shopify/Product/" + n,
    }));
    pdpState.siblings.push(CURRENT);
    const { container } = render(
      await ProductDetailPage({
        params: Promise.resolve({ locale: "en", code: CURRENT.code }),
        searchParams: Promise.resolve({ series: "winter" }),
      }),
    );
    expect(pdpState.requestedSeries).toEqual(["winter"]);
    expect(
      [...container.querySelectorAll("section.mt-10 a[href^='/products/']")].map((a) =>
        a.getAttribute("href"),
      ),
    ).toEqual(["3", "1", "2"].map((n) => "/products/" + n + "?series=winter"));
  } finally {
    SERIES.pop();
  }
});
it("ignores unrelated collection hints", async () => {
  await ProductDetailPage({
    params: Promise.resolve({ locale: "en", code: CURRENT.code }),
    searchParams: Promise.resolve({ series: "featured" }),
  });
  expect(pdpState.requestedSeries).toEqual(["playful-life"]);
});

it.each([
  ["gb", "GB"],
  ["SG", "SG"],
  ["XX", "US"],
  [["CA", "HK"], "US"],
] as const)(
  "uses the same market in metadata and the visible offer for %s",
  async (input, expected) => {
    pdpState.product = {
      ...CURRENT,
      currency: expected === "SG" ? "SGD" : expected === "GB" ? "GBP" : "USD",
    };
    const country = typeof input === "string" ? input : [...input];
    const props = {
      params: Promise.resolve({ locale: "en", code: CURRENT.code }),
      searchParams: Promise.resolve({ country }),
    };
    const meta = await generateMetadata(props);
    expect(meta.alternates?.canonical).toBe("/products/" + CURRENT.code);
    expect(meta.openGraph?.url).toBe("/products/" + CURRENT.code);
    const { container } = render(await ProductDetailPage(props));
    expect(pdpState.countries).toEqual([expected, expected]);
    const ld = jsonLdOfType(container, "Product");
    expect(ld.offers).toMatchObject({
      url:
        SITE_URL + "/products/" + CURRENT.code + (expected === "US" ? "" : "?country=" + expected),
      priceCurrency: pdpState.product.currency,
    });
  },
);

it.each([
  ["SG", "SGD", "SGD 49.90"],
  ["MY", "MYR", "MYR 49.90"],
  ["TH", "THB", "THB 49.90"],
  ["US", "USD", "$49.90USD"],
  ["CA", "CAD", "CA$49.90CAD"],
  ["GB", "GBP", "£49.90GBP"],
  ["AU", "AUD", "A$49.90AUD"],
  ["NZ", "AUD", "A$49.90AUD"],
  ["HK", "HKD", "HK$49.90HKD"],
  ["GB", "SGD", "SGD 49.90"],
  [undefined, "USD", "$49.90"],
] as const)(
  "labels the title price once for %s with live %s",
  async (country, currency, expected) => {
    pdpState.product = { ...CURRENT, currency };
    const { container } = render(
      await ProductDetailPage({
        params: Promise.resolve({ locale: "en", code: CURRENT.code }),
        searchParams: Promise.resolve({ country }),
      }),
    );
    expect(container.querySelector("h1 + p")?.textContent?.replace(/\s+/g, " ")).toBe(expected);
  },
);

it("pairs a single backorder date with the existing badge on merchant landings", async () => {
  pdpState.product = {
    ...CURRENT,
    shopifyVariantId: "gid://shopify/ProductVariant/123",
    purchaseStatus: { kind: "restocking", expectedShipDate: "2027-01-07" },
  };
  const ui = await ProductDetailPage({
    params: Promise.resolve({ locale: "en", code: CURRENT.code }),
    searchParams: Promise.resolve({ country: "US" }),
  });
  render(ui);
  const mobile = within(screen.getByTestId("pdp-buybar"));
  expect(mobile.getByText("Pre-order")).toBeVisible();
  expect(mobile.getByText("Backorders expected to ship Jan 7, 2027")).toBeVisible();
  expect(mobile.getAllByText(/Jan 7/)).toHaveLength(1);
});

it.each([
  ["GB", "USD"],
  ["SG", "USD"],
  ["US", "GBP"],
])(
  "renders the live currency %s receives without applying feed constraints",
  async (country, currency) => {
    pdpState.product = {
      ...CURRENT,
      currency,
      shopifyVariantId: "gid://shopify/ProductVariant/123",
    };
    const props = {
      params: Promise.resolve({ locale: "en", code: CURRENT.code }),
      searchParams: Promise.resolve({ country }),
    };
    expect((await generateMetadata(props)).robots ?? {}).not.toMatchObject({ index: false });
    const { container } = render(await ProductDetailPage(props));
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("heading", { name: CURRENT.name.en, level: 1 })).toBeVisible();
    expect(jsonLdOfType(container, "Product").offers).toMatchObject({ priceCurrency: currency });
  },
);

describe("conditional Guardian Angel correction", () => {
  const old = () =>
    ProductDetailPage({
      params: Promise.resolve({ locale: "en", code: "gurardian-angel" }),
      searchParams: Promise.resolve({ country: "GB", utm_source: "email" }),
    });
  it("keeps the live original URL and does not make a second lookup", async () => {
    await old();
    expect(pdpState.countries).toEqual(["GB"]);
  });
  it("only redirects the retired URL once the same Shopify item has the new handle", async () => {
    pdpState.product = null;
    pdpState.correctedId = "gid://shopify/Product/10557559734561";
    await expect(old()).rejects.toThrow(
      "permanentRedirect(/products/guardian-angel?country=GB&utm_source=email)",
    );
    expect(pdpState.countries).toEqual(["GB", "GB"]);
  });
  it.each([undefined, "gid://shopify/Product/42"])(
    "does not redirect to a missing or unrelated target %s",
    async (id) => {
      pdpState.product = null;
      pdpState.correctedId = id;
      await expect(old()).rejects.toThrow("notFound()");
    },
  );
  it("keeps Shopify errors retryable", async () => {
    pdpState.shopifyUnavailable = true;
    await expect(old()).resolves.toBeTruthy();
    expect(pdpState.countries).toEqual(["GB"]);
  });
});

describe("explicit Shopify handle corrections", () => {
  it("preserves the offer country and repeated campaign keys on an approved 308", async () => {
    productHandleAliases["old-example"] = "new-example";
    try {
      await expect(
        ProductDetailPage({
          params: Promise.resolve({ locale: "en", code: "OLD-EXAMPLE" }),
          searchParams: Promise.resolve({
            country: "GB",
            utm_source: ["email", "new & more"],
            fbclid: "xyz",
            gclid: "test",
          }),
        }),
      ).rejects.toThrow(
        "permanentRedirect(/products/new-example?country=GB&utm_source=email&utm_source=new+%26+more&fbclid=xyz&gclid=test)",
      );
      expect(pdpState.countries).toEqual([]);
    } finally {
      delete productHandleAliases["old-example"];
    }
  });
});
