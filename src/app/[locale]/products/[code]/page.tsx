import { pendingProductHandleAliases } from "@/lib/catalog/brand";
import { deliveryForDestination } from "@/lib/shipping-guidance";
import { publishedOrder } from "@/server/series-navigation/product-order";
import { arrangeSeries } from "@/lib/catalog/series-product-order";
import { priorityFacts } from "@/lib/catalog/product-priority";
import { seriesForProduct } from "@/lib/catalog/series-navigation";
import { CommerceUnavailable } from "@/components/CommerceUnavailable";
import { ShopifyPageTracking } from "@/components/collabs/ShopifyTracking";
import { shopifyTrackingEnabled } from "@/server/collabs/mode";
import {
  pageAlternates,
  isDraftProductHandle,
  pageMetadata,
  productImageAlt,
  productSearchCopy,
} from "@/lib/seo/metadata";
import { catalogResult } from "@/server/catalog/result";
import Image from "next/image";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { publicPath } from "@/i18n/routing";
import {
  getLiveProductByCode,
  getLiveProductsBySeries,
  getLiveSeriesList,
} from "@/server/catalog/live";
import { getProductHandleAlias, merchSeriesName } from "@/lib/catalog";
import { presentScheduledProductCopy } from "@/lib/catalog/launch-copy";
import { extractEstimatedDelivery } from "@/lib/catalog/product-delivery";
import { extractProductStyling } from "@/lib/catalog/product-styling";
import { env } from "@/lib/env";
import { merchantCountry } from "@/lib/merchant-market";
import { pickCountry } from "@/lib/geo";
import { formatPrice } from "@/lib/pricing";
import { ProductDeliveryNotice } from "@/components/product/ProductDeliveryNotice";
import { PurchaseActions } from "@/components/product/PurchaseActions";
import { ProductStatusNotice } from "@/components/product/ProductStatusNotice";
import { MetaProductView } from "@/components/marketing/MetaTracking";
import { ProductGallery } from "@/components/product/ProductGallery";
import { StickyBuyBar } from "@/components/product/StickyBuyBar";
import { Reveal } from "@/components/Reveal";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbJsonLd, productJsonLd } from "@/lib/seo/jsonld";
import { Suspense } from "react";
import { ProductBuyerPhotos } from "@/components/product/ProductBuyerPhotos";
import { ProductDetailPhotos } from "@/components/product/ProductDetailPhotos";
import { getPublishedProductDetailContent } from "@/server/product-detail-content/store";
import { ProductGiftOffers } from "@/components/product/ProductGiftOffers";
import { ProductLaunchCountdown } from "@/components/product/ProductLaunchCountdown";
import { OrderGiftDetail } from "@/components/product/OrderGiftDetail";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { SWAN_QUEEN_GIFT_CODE } from "@/lib/order-gifts";

export const dynamic = "force-dynamic";

type ProductQuery = {
  variant?: string | string[];
  series?: string | string[];
  country?: string | string[];
};

function productRedirectPath(locale: string, target: string, params?: ProductQuery) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined) for (const part of [value].flat()) query.append(key, part);
  }
  return publicPath(locale, `/products/${target}`) + (query.size ? "?" + query.toString() : "");
}

async function productMarket(code: string, params?: Promise<ProductQuery>) {
  const offerCountry =
    code === TOTE_GIFT_CODE || code === SWAN_QUEEN_GIFT_CODE
      ? undefined
      : merchantCountry((await params)?.country);
  return { offerCountry, country: offerCountry ?? pickCountry(await headers()) };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  searchParams?: Promise<ProductQuery>;
  params: Promise<{ locale: string; code: string }>;
}): Promise<import("next").Metadata> {
  const { locale, code } = await params;
  const { country } = await productMarket(code, searchParams);
  const result = await catalogResult(getLiveProductByCode(code, country));
  if (result.status === "unavailable")
    return {
      title: "A moment with OFFY",
      robots: { index: false, follow: true },
      alternates: pageAlternates(locale, `/products/${code}`),
      openGraph: { title: "A moment with OFFY", images: [] },
    };
  const product = result.data;
  if (!product) return {};
  const metadata = pageMetadata(
    locale,
    `/products/${product.code}`,
    productSearchCopy(product, locale),
  );
  return {
    ...metadata,
    ...(isDraftProductHandle(product.code) ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      ...metadata.openGraph,
      images: product.images.map((url, i) => ({ url, alt: productImageAlt(product, i, locale) })),
    },
  };
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; code: string }>;
  searchParams?: Promise<ProductQuery>;
}) {
  const { locale, code } = await params;
  // Shopify 改过 handle 的商品:旧 URL 发 308 到当前地址,而不是 404
  // (外链/收藏/搜索结果不该因为商家改了个 handle 就全断)。映射表见
  // lib/catalog/brand.ts 的 productHandleAliases。
  // 用 publicPath 而不是拼 `/${locale}`:英文站无前缀,直跳 `/products/x`,
  // 少一跳 next-intl 的前缀收敛。
  const alias = getProductHandleAlias(code);
  if (alias) permanentRedirect(productRedirectPath(locale, alias, await searchParams));
  // 实时拉取:标题/图片/价格/描述/库存/结算变体 ID 均为 Shopify 当前真实值,

  const { country, offerCountry } = await productMarket(code, searchParams);
  const result = await catalogResult(getLiveProductByCode(code, country));
  if (result.status === "unavailable")
    return (
      <div className="container-site section-y">
        <CommerceUnavailable scene="product" heading="h1" />
      </div>
    );
  const product = result.data;
  if (!product) {
    const pending = pendingProductHandleAliases.get(code.toLowerCase());
    if (!pending) notFound();
    const target = await catalogResult(getLiveProductByCode(pending.target, country));
    if (target.status === "unavailable")
      return (
        <div className="container-site section-y">
          <CommerceUnavailable scene="product" heading="h1" />
        </div>
      );
    if (target.data?.shopifyProductId !== pending.productId) notFound();
    permanentRedirect(productRedirectPath(locale, pending.target, await searchParams));
  }
  if (product.code === TOTE_GIFT_CODE && !product.isUpcoming) {
    if (!product.toteGift)
      return (
        <div className="container-site section-y">
          <CommerceUnavailable scene="product" heading="h1" />
        </div>
      );
    const variant = (await searchParams)?.variant;
    const initialVariantId =
      typeof variant === "string"
        ? product.toteGift.styles.find(({ id }) => id.split("/").at(-1) === variant)?.id
        : undefined;
    const description = product.descriptionBlocks?.[locale === "zh" ? "zh" : "en"] ?? [];
    const giftCopy =
      /^(?:🎁\s*)?(?:buy 3 offys, get 1 free tote bag|this listing is exclusively for customers purchasing 3 or more offys|one free tote bag per order|want to buy the tote bag on its own\?)/i;
    const giftBreadcrumb = breadcrumbJsonLd(
      [
        { name: "Home", path: publicPath(locale, "/") },
        { name: "Shop", path: publicPath(locale, "/products") },
        {
          name: "OFFY Illustrated Tote Bag",
          path: publicPath(locale, `/products/${product.code}`),
        },
      ],
      env.SITE_URL,
    );
    return (
      <>
        <JsonLd data={giftBreadcrumb} />
        <OrderGiftDetail
          key={initialVariantId}
          code={TOTE_GIFT_CODE}
          gift={product.toteGift}
          images={product.images}
          initialVariantId={initialVariantId}
          purchaseStatus={product.purchaseStatus}
          description={description.filter(({ text }) => !giftCopy.test(text))}
        />
      </>
    );
  }
  if (product.code === SWAN_QUEEN_GIFT_CODE && !product.isUpcoming) {
    const giftBreadcrumb = breadcrumbJsonLd(
      [
        { name: "Home", path: publicPath(locale, "/") },
        { name: "Shop", path: publicPath(locale, "/products") },
        { name: "SWAN QUEEN", path: publicPath(locale, `/products/${product.code}`) },
      ],
      env.SITE_URL,
    );
    return (
      <>
        <JsonLd data={giftBreadcrumb} />
        <OrderGiftDetail
          code={SWAN_QUEEN_GIFT_CODE}
          images={product.images}
          description={
            product.descriptionBlocks?.[locale === "zh" ? "zh" : "en"] ??
            (product.description.en ? [{ text: product.description.en, bold: false }] : [])
          }
          rewardVariantId={product.shopifyVariantId}
          available={product.isAvailable}
          purchaseStatus={product.purchaseStatus}
        />
      </>
    );
  }
  const releaseAt = product.releaseAt ?? null;
  const serverNow = Date.now();
  const previewWithoutSeries = product.isUpcoming && product.series === "merch";
  const isOrdinaryDoll = product.series !== "merch" && !product.isUpcoming;
  const detailContent = getPublishedProductDetailContent();
  const visibleSpecItems = detailContent.specs.items.filter((item) => item.enabled);
  const showSpecsBlock =
    isOrdinaryDoll && detailContent.specs.display !== "hidden" && visibleSpecItems.length > 0;

  const t = await getTranslations("product");
  const tCommon = await getTranslations("common");
  // A collection hint can only select a registered, verified membership. It never changes
  // the canonical product, market, commercial classification or purchase actions.
  const hint = (await searchParams)?.series;
  const seriesList = await getLiveSeriesList(true).catch(() => []);
  const source = seriesList.find(
    (s) =>
      s.slug === hint &&
      s.shopifyCollectionId &&
      product.shopifyCollectionIds?.includes(s.shopifyCollectionId),
  );
  const primary = seriesForProduct(
    product,
    seriesList.filter((s) => !s.hidden),
  );
  const group = source ?? primary ?? seriesList.find((s) => s.slug === product.series);
  const liveSeries = group?.hidden ? undefined : group;
  const order = publishedOrder(group?.shopifyCollectionId);
  const useGroup = group && (product.series !== "merch" || source || order.length > 0);
  const relatedProducts = previewWithoutSeries
    ? []
    : await getLiveProductsBySeries(useGroup ? group.slug : product.series, country).catch(
        () => [],
      );
  const suffix = source ? "?series=" + encodeURIComponent(source.slug) : "";
  // 周边可以关联手动启用的系列。没有可见入口时只保留周边文字。
  const seriesName =
    liveSeries?.name ??
    (product.series === "merch" && !previewWithoutSeries ? merchSeriesName : undefined);
  const seriesLabel = seriesName ? (locale === "zh" ? seriesName.zh : seriesName.en) : "";
  // Shopify 单语言:zh 描述暂缺时回退英文原文(后续 Translate & Adapt 接管)
  const description =
    locale === "zh" ? product.description.zh || product.description.en : product.description.en;
  // 结构化描述段落(descriptionHtml):加粗导语 + 正文,优先于整段 description 展示
  const descriptionBlocks =
    locale === "zh"
      ? (product.descriptionBlocks?.zh ?? product.descriptionBlocks?.en)
      : product.descriptionBlocks?.en;
  const blocks = descriptionBlocks?.length
    ? descriptionBlocks
    : description
      ? [{ text: description, bold: false }]
      : [];
  const { outfit, glasses, description: stylingRemaining } = extractProductStyling(blocks);
  const canShowInStockDelivery =
    product.isAvailable &&
    Boolean(product.shopifyVariantId) &&
    !product.isUpcoming &&
    !product.purchaseStatus &&
    !product.isQuoteOnly;
  const { estimatedDelivery: originalDelivery, description: descriptionParagraphs } =
    canShowInStockDelivery
      ? extractEstimatedDelivery(stylingRemaining, product.estimatedDelivery)
      : { estimatedDelivery: undefined, description: stylingRemaining };
  const estimatedDelivery = product.estimatedDelivery
    ? originalDelivery
    : deliveryForDestination(originalDelivery, country);
  const siblings = (
    useGroup ? arrangeSeries(relatedProducts, order, priorityFacts) : relatedProducts
  ).filter((p) => p.code !== product.code);

  // 结构化数据(第 2 批 SEO):Product+Offer 用本页渲染的同一份 product
  // (含访客市场币种),面包屑的每一级都走 publicPath + SITE_URL.
  // merch 没有系列页,面包屑里就不放系列这一级(不能伪造 /collections/merch).
  const productName = locale === "zh" ? product.name.zh : product.name.en;
  const visibleCopy =
    product.isUpcoming && releaseAt
      ? presentScheduledProductCopy(productName, descriptionParagraphs)
      : { name: productName, description: descriptionParagraphs };
  const headingPrice = product.isUpcoming
    ? null
    : formatPrice(product.priceCents, product.currency, locale);
  const seriesHref = liveSeries ? publicPath(locale, `/collections/${liveSeries.slug}`) : null;
  const breadcrumbLd = breadcrumbJsonLd(
    [
      { name: tCommon("nav.home"), path: publicPath(locale, "/") },
      { name: t("shopBreadcrumb"), path: publicPath(locale, "/products") },
      ...(seriesHref ? [{ name: seriesLabel, path: seriesHref }] : []),
      { name: productName, path: publicPath(locale, `/products/${product.code}`) },
    ],
    env.SITE_URL,
  );

  return (
    <>
      {!product.isUpcoming && (
        <JsonLd
          data={productJsonLd({
            product,
            locale,
            siteUrl: env.SITE_URL,
            estimatedDelivery,
            country,
            offerCountry,
          })}
        />
      )}
      <JsonLd data={breadcrumbLd} />
      {product.shopifyView && !product.isUpcoming && shopifyTrackingEnabled() && (
        <ShopifyPageTracking
          resource={{
            path: publicPath(locale, `/products/${product.code}`),
            product: product.shopifyView,
          }}
        />
      )}
      {!product.isUpcoming && (
        <MetaProductView
          product={{
            code: product.code,
            quantity: 1,
            priceCents: product.priceCents,
            currency: product.currency,
          }}
        />
      )}
      {/* 版心改 `.container-site`(16px / 8%),不再自带 `px-6`:两套边距会让
          PDP 的 logo 与标题左边缘对不齐(方案 #22)。纵向 py-12 → 窄屏 24px,
          md 起恢复 48px(≥1024px 与改动前一致)。 */}
      <div className="container-site py-6 md:py-12">
        <nav className="text-ink-muted mb-6 flex items-center gap-2 text-sm">
          {/* 面包屑原来只有 32×20px 命中区(方案 #23);--quiet 保证视觉行高不动 */}
          <Link href="/products" className="link-line tap-target--quiet">
            {t("shopBreadcrumb")}
          </Link>
          {seriesLabel && (
            <>
              <span aria-hidden>/</span>
              {liveSeries ? (
                <Link
                  href={`/collections/${liveSeries.slug}`}
                  className="link-line tap-target--quiet"
                >
                  {seriesLabel}
                </Link>
              ) : (
                <span>{seriesLabel}</span>
              )}
            </>
          )}
        </nav>

        {/* `min-w-0` 不能省:窄屏下两列都是单列栅格项,而图区里那条自图集横滑条
            (Shopify `images(first: 10)` 最多 10 × 56px + 9 × 10px gap = 650px)的
            min-content 会顺着栅格项的 `min-width:auto` 把整条轨道撑到 650px ——
            375px 的屏直接横向溢出(实测 scrollWidth 402)。栅格项显式 min-w-0 后
            轨道回到版心宽度,超出的部分交给 `.hscroll` 自己横滑。
            注:同系列那排小图已按老板诉求删除后,这里剩的**唯一**一条横滑条就是
            自图集,它比被删掉的那排(6 × 56 + 5 × 10 = 386px)**更宽**,
            所以 min-w-0 更不能省。 */}
        <div className="grid gap-6 md:gap-12 lg:grid-cols-[6fr_5fr]">
          {/* 图区 */}
          <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-card bg-paper shadow-soft overflow-hidden p-2">
              {/* 主图是**可切换的自图集**:Shopify 侧 images(first: 10) 取回最多 10 张。
                  同系列其它商品的小图条已删除(与页尾 More 网格字面重复),
                  换款入口统一走页尾的「More from this series」。 */}
              <ProductGallery
                images={product.images}
                alt={locale === "zh" ? product.name.zh : product.name.en}
                imageAlts={product.images.map((_, i) => productImageAlt(product, i, locale))}
                sizes="(max-width:1024px) 100vw, 55vw"
              />
            </div>
          </div>

          <div
            className={product.isUpcoming ? "min-w-0 space-y-4" : "min-w-0 space-y-5 md:space-y-6"}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
              <h1 className="font-display min-w-0 text-3xl font-semibold tracking-tight break-words md:text-4xl">
                {visibleCopy.name}
              </h1>
              {headingPrice !== null && (
                <p className="font-display text-ink text-xl font-medium tabular-nums md:text-2xl">
                  {headingPrice}
                  {offerCountry && !headingPrice.includes(product.currency) && (
                    <span className="ml-1 text-sm">{product.currency}</span>
                  )}
                </p>
              )}
              {product.purchaseStatus?.kind !== "on-hold" &&
                product.maxQuantityPerOrder !== undefined && (
                  <p className="text-ink-soft w-full text-sm">{tCommon("cart.orderLimit")}</p>
                )}
            </div>

            {product.isUpcoming ? (
              <ProductLaunchCountdown
                key={product.code}
                releaseAt={releaseAt}
                serverNow={serverNow}
              />
            ) : (
              (() => {
                const actions = (
                  <div className="max-md:hidden">
                    <PurchaseActions
                      offerCountry={offerCountry}
                      code={product.code}
                      isAvailable={product.isAvailable && Boolean(product.shopifyVariantId)}
                      isUpcoming={false}
                      purchaseStatus={product.purchaseStatus}
                      maxQuantityPerOrder={product.maxQuantityPerOrder}
                    />
                  </div>
                );
                return estimatedDelivery ? (
                  <div className="-mt-2 md:mt-0">
                    <ProductDeliveryNotice deliveryWindow={estimatedDelivery} className="md:mb-3" />
                    {actions}
                  </div>
                ) : (
                  actions
                );
              })()
            )}

            {product.isAvailable && !product.isUpcoming && product.shopifyVariantId && (
              <Suspense key={product.code + country} fallback={null}>
                <ProductGiftOffers
                  handle={product.code}
                  country={country}
                  variantId={product.shopifyVariantId}
                />
              </Suspense>
            )}

            {outfit && (
              <dl className="border-cream-line grid grid-cols-2 gap-3 border-t pt-4 text-sm">
                <div className="only:col-span-2">
                  <dt className="font-medium">{t("styling.outfit")}</dt>
                  <dd className="text-ink-muted mt-1">{t("styling.attached")}</dd>
                </div>
                {glasses && (
                  <div className="border-cream-line border-l pl-3">
                    <dt className="font-medium">{t("styling.glasses")}</dt>
                    <dd className="text-ink-muted mt-1">{t(`styling.${glasses}`)}</dd>
                  </div>
                )}
              </dl>
            )}
            {visibleCopy.description.length > 0 && (
              <div
                className={
                  product.isUpcoming
                    ? "text-ink space-y-2 text-[15px] leading-relaxed md:text-base"
                    : "text-ink border-cream-line space-y-2 border-t pt-3 text-sm leading-relaxed md:text-base"
                }
              >
                {visibleCopy.description.map((block, index) => (
                  <p key={index} className={block.bold ? "font-bold" : undefined}>
                    {block.text}
                  </p>
                ))}
              </div>
            )}

            <Suspense key={product.code + country + "-media"} fallback={null}>
              <ProductDetailPhotos
                handle={product.code}
                country={country}
                allowCustomGuides={isOrdinaryDoll}
              />
            </Suspense>

            {showSpecsBlock && (
              <details
                data-product-specs
                open={detailContent.specs.display === "expanded" || undefined}
                className="border-cream-line group border-t pt-3 text-sm"
              >
                <summary className="focus-ring text-ink flex cursor-pointer list-none items-center justify-between gap-4 py-1.5 font-medium marker:content-none">
                  <span>{detailContent.specs.heading}</span>
                  <span
                    aria-hidden
                    className="text-ink-muted shrink-0 transition-transform group-open:rotate-45"
                  >
                    ＋
                  </span>
                </summary>
                <dl className="text-ink-soft mt-3 space-y-3 pb-1 text-xs leading-relaxed">
                  {visibleSpecItems.map((item) => (
                    <div key={item.id}>
                      <dt className="text-ink font-medium">{item.label}</dt>
                      <dd className="mt-0.5">
                        {item.body}
                        {item.linkLabel && item.linkHref && (
                          <>
                            {" "}
                            {item.linkHref.startsWith("/") ? (
                              <Link
                                href={item.linkHref}
                                className="text-ink underline underline-offset-2"
                              >
                                {item.linkLabel}
                              </Link>
                            ) : (
                              <a
                                href={item.linkHref}
                                target="_blank"
                                rel="noreferrer"
                                className="text-ink underline underline-offset-2"
                              >
                                {item.linkLabel}
                              </a>
                            )}
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
        </div>

        <Suspense key={product.code} fallback={null}>
          <ProductBuyerPhotos handle={product.code} country={country} productName={productName} />
        </Suspense>

        {/* 相关 */}
        {siblings.length > 0 && (
          <section className="mt-10 md:mt-20">
            <Reveal className="mb-6">
              <h2 className="font-display text-2xl font-semibold tracking-tight">{t("related")}</h2>
            </Reveal>
            {/* 窄屏 3 列 → 2 列:3 列时每格只有 98.3px,商品名被砍到 14 个字符以内
              (方案 #16);sizes 也要跟着改,否则按 33vw 过采。 */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:grid-cols-6">
              {siblings.map((sibling) => (
                <Link
                  key={sibling.code}
                  href={`/products/${sibling.code}${suffix}`}
                  className="group"
                >
                  <div className="rounded-soft bg-paper relative aspect-[3/4] overflow-hidden">
                    {sibling.images[0] && (
                      <Image
                        src={sibling.images[0]}
                        alt={sibling.name.en}
                        fill
                        sizes="(max-width:768px) 50vw, 16vw"
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                  </div>
                  <p className="text-ink-soft mt-2 truncate text-xs">
                    {locale === "zh" ? sibling.name.zh : sibling.name.en}
                  </p>
                  {sibling.purchaseStatus && (
                    <ProductStatusNotice
                      status={sibling.purchaseStatus}
                      compact
                      className="mt-1.5"
                    />
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* 吸底购买条:必须在 `.container-site` 之外、且是页面内容最后一个流内子元素
          —— sticky + bottom:0 靠"自然位置在视口下方时上提贴住视口底"工作,
          若塞进信息区的列里,它的 containing block 只有那一列高,滚过半屏就失效。
          祖先链上不得有 overflow-hidden(方案 R3);`md:hidden` 保证桌面端不存在。 */}
      {!product.isUpcoming && (
        <StickyBuyBar
          offerCountry={offerCountry}
          code={product.code}
          priceCents={product.priceCents}
          currency={product.currency}
          locale={locale}
          isAvailable={product.isAvailable && Boolean(product.shopifyVariantId)}
          isUpcoming={false}
          purchaseStatus={product.purchaseStatus}
          maxQuantityPerOrder={product.maxQuantityPerOrder}
        />
      )}
    </>
  );
}
