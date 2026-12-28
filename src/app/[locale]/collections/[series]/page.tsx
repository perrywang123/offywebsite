import { publishedOrder } from "@/server/series-navigation/product-order";
import { arrangeSeries } from "@/lib/catalog/series-product-order";
import { priorityFacts } from "@/lib/catalog/product-priority";
import { CommerceUnavailable } from "@/components/CommerceUnavailable";
import { ShopifyPageTracking } from "@/components/collabs/ShopifyTracking";
import { shopifyTrackingEnabled } from "@/server/collabs/mode";
import { seriesMap } from "@/lib/catalog/series";
import { catalogResult } from "@/server/catalog/result";
import type { Metadata } from "next";
import { pageMetadata, seriesSearchCopy } from "@/lib/seo/metadata";
import Image from "next/image";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { publicPath } from "@/i18n/routing";
import { env } from "@/lib/env";
import { pickCountry } from "@/lib/geo";
import { getLiveProductsBySeries, getLiveSeriesList } from "@/server/catalog/live";
import { ProductGrid } from "@/components/product/ProductGrid";
import { CategoryTabs } from "@/components/layout/CategoryTabs";
import { Reveal } from "@/components/Reveal";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/seo/jsonld";

export const dynamic = "force-dynamic";

/**
 * 本页自己的 metadata。
 *
 * 系列名取 `getLiveSeriesList()` 的**实时值**(商家改 Shopify Collection 标题,
 * 下次请求就生效),不写死;查不到该 slug 时退回 "Series" —— 此时页面主体
 * 会 notFound(),metadata 只是不留下一个继承自首页的 canonical。
 * Merchants can supply Shopify search copy; new series use their live collection text by default.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; series: string }>;
}): Promise<Metadata> {
  const { locale, series: slug } = await params;
  const result = await catalogResult(getLiveSeriesList(true));
  if (result.status === "unavailable")
    return {
      ...pageMetadata(locale, `/collections/${slug}`, {
        title: "Series | is.offy",
        description: "Explore OFFY series.",
      }),
      robots: { index: false, follow: true },
    };
  const series = result.data.find((s) => s.slug === slug);
  const country = pickCountry(await headers());
  const productsResult = series
    ? await catalogResult(getLiveProductsBySeries(series.slug, country))
    : null;
  return {
    ...pageMetadata(
      locale,
      `/collections/${slug}`,
      series
        ? seriesSearchCopy(series)
        : { title: "Series | is.offy", description: "Explore OFFY series." },
    ),
    ...(productsResult?.status === "unavailable" ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function SeriesPage({
  params,
}: {
  params: Promise<{ locale: string; series: string }>;
}) {
  const { locale, series: slug } = await params;
  const t = await getTranslations("catalog");
  const tCommon = await getTranslations("common");
  // 价格按访客所在国家的市场币种(读 headers() → 本页按请求渲染)。
  const country = pickCountry(await headers());

  // 实时拉取:系列名称/该系列下的商品清单均来自 Shopify 当前真实状态,

  const result = await catalogResult(getLiveSeriesList(true));
  if (result.status === "unavailable")
    return (
      <div className="container-site section-y">
        <CommerceUnavailable heading="h1" />
      </div>
    );
  const seriesList = result.data.filter((s) => !s.hidden);
  const series = result.data.find((s) => s.slug === slug);
  if (!series) notFound();
  const productsResult = await catalogResult(getLiveProductsBySeries(series.slug, country));
  if (productsResult.status === "unavailable")
    return (
      <div className="container-site section-y">
        <CommerceUnavailable heading="h1" />
      </div>
    );
  const products = arrangeSeries(
    productsResult.data,
    publishedOrder(series.shopifyCollectionId),
    priorityFacts,
  );
  const idx = seriesList.findIndex((s) => s.slug === slug);
  const name = locale === "zh" ? series.name.zh : series.name.en;
  const tagline = locale === "zh" ? series.tagline.zh : series.tagline.en;
  const looksCount = t("looksCount", { count: products.length });
  const handle = series.shopifyHandle ?? seriesMap[series.slug]?.shopifyHandle;
  // 第 2 批 SEO:Home > Series > 系列名。系列名取上面渲染 h1 的同一个值。
  const breadcrumbLd = breadcrumbJsonLd(
    [
      { name: tCommon("nav.home"), path: publicPath(locale, "/") },
      { name: tCommon("nav.series"), path: publicPath(locale, "/collections") },
      { name, path: publicPath(locale, `/collections/${series.slug}`) },
    ],
    env.SITE_URL,
  );
  const collectionLd = collectionPageJsonLd({
    name,
    description: seriesSearchCopy(series).description,
    path: `/collections/${series.slug}`,
    products,
    locale,
    siteUrl: env.SITE_URL,
  });

  return (
    <>
      <JsonLd data={breadcrumbLd} />
      {series.shopifyCollectionId && handle && shopifyTrackingEnabled() && (
        <ShopifyPageTracking
          resource={{
            path: publicPath(locale, `/collections/${series.slug}`),
            collection: { id: series.shopifyCollectionId, handle },
          }}
        />
      )}
      <CategoryTabs series={seriesList} active={slug} locale={locale} />

      <section className="bg-ink relative flex min-h-[62vh] items-end overflow-hidden">
        <div className="animate-ken-burns absolute inset-0">
          <Image
            src={series.heroImage}
            alt={name}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
        </div>
        <div className="from-ink/85 via-ink/25 absolute inset-0 bg-gradient-to-t to-transparent" />
        <div className="grain absolute inset-0 opacity-[0.05]" />
        <div className="container-site relative z-10 pb-14">
          <p className="kicker kicker--on-dark mb-3">
            {idx < 0
              ? looksCount
              : t("seriesHeroKicker", {
                  n: String(idx + 1).padStart(2, "0"),
                  count: products.length,
                })}
          </p>
          <h1 className="font-display text-cream max-w-3xl text-5xl leading-[0.95] font-semibold tracking-tight [overflow-wrap:anywhere] uppercase md:text-7xl">
            {name}
          </h1>
          {tagline && <p className="text-cream/80 mt-4 max-w-md text-lg">{tagline}</p>}
        </div>
      </section>

      {/* 产品网格 */}
      <section className="container-site section-y lg:py-20">
        <Reveal className="mb-8 flex items-end justify-between">
          <p className="kicker">{looksCount}</p>
        </Reveal>
        <ProductGrid products={products} locale={locale} density="series" series={series.slug} />
      </section>
      <JsonLd data={collectionLd} />
    </>
  );
}
