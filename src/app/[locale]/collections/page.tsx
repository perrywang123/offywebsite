import { collectionPageJsonLd } from "@/lib/seo/jsonld";
import { JsonLd } from "@/components/seo/JsonLd";
import { env } from "@/lib/env";
import { overviewCover } from "@/lib/catalog/series-navigation";
import { CommerceUnavailable } from "@/components/CommerceUnavailable";
import { catalogResult } from "@/server/catalog/result";
import type { Metadata } from "next";
import Image from "next/image";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { pageMetadata, searchCopy } from "@/lib/seo/metadata";
import { pickCountry } from "@/lib/geo";
import { getLiveProductsBySeries, getLiveSeriesList } from "@/server/catalog/live";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";

/**
 * 系列封面 = 首页头图里该系列那一屏。
 *
 * 为什么不用商品图:系列卡片要表达的是"这一整个系列的世界观",头图那一屏正是
 * 为它拍的整组画面;而商品图是单个玩偶的棚拍,放在系列卡上会被读成"这个系列
 * 就这一款"。映射与 `lib/content.ts` 的 heroSlides 跳转一一对应。
 *
 * ⚠️ 文件名即**图内容** —— 2026-10-13 已按图内容改正过命名(此前
 * `hero-streetwear.jpg` / `hero-playful.jpg` 两个名字与内容相反,导致
 * outdoor-sporty 挂着裙子那组、playful-life 挂着运动那组)。核对口径:
 *   princess-lady  → hero-princess.jpg   白底人台、公主组
 *   outdoor-sporty → hero-streetwear.jpg 运动/护目镜/球衣组(Streetwear)
 *   playful-life   → hero-dressup.jpg    连衣裙/背带裤/深灰地面组(Dress-up)
 * 改这里之前请先打开图片确认内容,不要凭文件名猜(本轮 bug 就是这么来的)。
 */
/**
 * 本页自己的 metadata。没有它时页面会继承 layout 的 canonical(首页 `/`),
 * 被 Google 判成首页副本。canonical 走 `publicPath()`,英文站无语言前缀。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const country = pickCountry(await headers());
  const result = await catalogResult(
    (async () => {
      const list = await getLiveSeriesList();
      await Promise.all(list.map((s) => getLiveProductsBySeries(s.slug, country)));
      return list;
    })(),
  );
  return {
    ...(result.status === "unavailable" ? { robots: { index: false, follow: true } } : {}),
    ...pageMetadata(locale, "/collections", searchCopy["/collections"]),
  };
}

export default async function CollectionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations("catalog");
  const country = pickCountry(await headers());

  // 实时拉取:系列名称跟随 Shopify Collection 标题,张数来自该系列当前真实的商品清单。
  const result = await catalogResult(
    (async () => {
      const list = await getLiveSeriesList();
      return Promise.all(
        list.map(async (s) => ({
          ...s,
          count: (await getLiveProductsBySeries(s.slug, country)).length,
          image: overviewCover(s),
        })),
      );
    })(),
  );
  if (result.status === "unavailable")
    return (
      <div className="container-site section-y">
        <h1 className="font-display mb-8 text-4xl font-semibold">{t("seriesTitle")}</h1>
        <CommerceUnavailable />
      </div>
    );
  const series = result.data.map((s) => ({
    name: locale === "zh" ? s.name.zh : s.name.en,
    path: `/collections/${s.slug}`,
    count: s.count,
    image: s.image,
  }));

  return (
    <div className="container-site section-y lg:py-12">
      {series.length > 0 && (
        <JsonLd
          data={collectionPageJsonLd({
            name: t("seriesTitle"),
            description: t("seriesSubtitle"),
            path: "/collections",
            siteUrl: env.SITE_URL,
            locale,
            series,
          })}
        />
      )}
      <header className="mb-10">
        <p className="kicker mb-3">{t("seriesKicker")}</p>
        {/* 用系列页专属 key,不与 /products 共用 —— 两个页面的标题/副标题文案不同。 */}
        <h1 className="font-display text-4xl font-semibold tracking-tight uppercase md:text-5xl">
          {t("seriesTitle")}
        </h1>
        <p className="text-ink-soft mt-3 max-w-[52ch] text-sm leading-relaxed tracking-[var(--tracking-10)] uppercase">
          {t("seriesSubtitle")}
        </p>
      </header>

      {!series.length && (
        <Link className="underline" href="/products">
          {locale === "zh" ? "查看全部商品" : "Browse All Products"} →
        </Link>
      )}
      <div className="flex flex-col gap-6">
        {series.map((s, i) => {
          const { name, path: href } = s;
          const count = t("looksCount", { count: s.count });
          const card = (
            <Link
              key={href}
              href={href}
              className="group rounded-card bg-paper relative block aspect-[3250/2041] overflow-hidden"
            >
              <Image
                src={s.image}
                priority={i === 0}
                fetchPriority={i === 0 ? "high" : undefined}
                alt={name}
                fill
                sizes="(max-width:768px) 100vw, 1200px"
                className="ease-editorial object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="from-ink/50 absolute inset-0 bg-gradient-to-t via-transparent to-transparent" />
              <div className="absolute inset-x-6 bottom-6 flex items-end justify-between gap-3 md:inset-x-10 md:bottom-9">
                <div className="min-w-0">
                  <p className="text-cream/80 text-[11px] font-semibold tracking-[var(--tracking-18)] uppercase md:text-xs">
                    {String(i + 1).padStart(2, "0")}
                  </p>
                  <p className="font-display text-cream mt-1 text-2xl font-semibold [overflow-wrap:anywhere] md:text-4xl">
                    {name}
                  </p>
                </div>
                <p className="text-cream/70 shrink-0 text-xs md:text-sm">{count}</p>
              </div>
            </Link>
          );
          return i === 0 ? (
            card
          ) : (
            <Reveal key={href} delay={Math.min(i, 5) * 60}>
              {card}
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}
