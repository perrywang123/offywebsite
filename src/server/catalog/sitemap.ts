import { env } from "@/lib/env";
import { publicPath, routing } from "@/i18n/routing";
import { pageAlternates, isDraftProductHandle } from "@/lib/seo/metadata";
import { getLiveSeriesList } from "@/server/catalog/live";
import { POLICY_HANDLES } from "@/server/catalog/policies";
import { targetMarkets } from "@/server/catalog/regional";
import { listShopifyProducts, type ShopifyListItem } from "@/server/shopify/catalog";

export interface SitemapEntry {
  url: string;
  lastModified?: string;
  image?: string;
  imageTitle?: string;
  alternates: { languages: Record<string, string> };
}

/**
 * 全站 sitemap:静态路由 + 核心目标市场去重后的 Shopify 在架商品 + 可见系列页。
 *
 * - URL 一律由 `publicPath` 生成(无 `/en`、`/zh` 前缀)。
 * - 每个目标市场使用单次扁平 `listShopifyProducts` 查询(4 次请求替代 20 次),
 *   主市场失败时 fail-closed 抛错(route 返回 503),次市场抖动优雅降级。
 * - 自动排除 `untitled-*` 内部草稿/达人占位链接,并附带真实 `updatedAt` 与主图。
 */
export async function sitemapEntries(): Promise<SitemapEntry[]> {
  const base = env.SITE_URL.replace(/\/+$/, "");
  const primary = env.SHOPIFY_MARKET_COUNTRY.trim().toUpperCase() || "US";
  const secondaryMarkets = targetMarkets().filter((cc) => cc !== primary);

  const [primaryProducts, secondaryResults, seriesList] = await Promise.all([
    listShopifyProducts(fetch, primary),
    Promise.all(
      secondaryMarkets.map((cc) =>
        listShopifyProducts(fetch, cc).catch(() => [] as ShopifyListItem[]),
      ),
    ),
    getLiveSeriesList(),
  ]);

  const productsByHandle = new Map<string, ShopifyListItem>();
  for (const product of [...primaryProducts, ...secondaryResults.flat()]) {
    if (isDraftProductHandle(product.handle)) continue;
    if (!productsByHandle.has(product.handle)) {
      productsByHandle.set(product.handle, product);
    }
  }

  // 政策页必须进 sitemap:支付渠道/广告平台审核会检查政策可达性
  const staticPaths = [
    "",
    "/products",
    "/collections",
    "/about",
    "/our-story",
    "/bag-charm",
    "/faq",
    "/policies",
    ...POLICY_HANDLES.map((h) => `/policies/${h}`),
  ];
  const seriesPaths = seriesList.map((s) => `/collections/${s.slug}`);
  const products = [...productsByHandle.values()];

  const buildAlternates = (path: string) => ({
    languages: Object.fromEntries(
      Object.entries(pageAlternates(routing.defaultLocale, path).languages).map(([lang, href]) => [
        lang,
        base + href,
      ]),
    ),
  });

  return routing.locales.flatMap((locale) => [
    ...[...staticPaths, ...seriesPaths].map((path) => ({
      url: `${base}${publicPath(locale, path)}`,
      alternates: buildAlternates(path),
    })),
    ...products.map((p) => {
      const path = `/products/${p.handle}`;
      const absoluteImage = p.image ? new URL(p.image, `${base}/`).toString() : undefined;
      return {
        url: `${base}${publicPath(locale, path)}`,
        ...(p.updatedAt ? { lastModified: p.updatedAt } : {}),
        ...(absoluteImage ? { image: absoluteImage, imageTitle: p.title } : {}),
        alternates: buildAlternates(path),
      };
    }),
  ]);
}
