import Image from "next/image";
import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { newsFeature, type NewsItem } from "@/lib/content";
import { Reveal } from "@/components/Reveal";
import { ProductLaunchCountdown } from "@/components/product/ProductLaunchCountdown";
import { ProductStatusNotice } from "@/components/product/ProductStatusNotice";
import type { ProductPurchaseStatus } from "@/lib/catalog/purchase-status";

type NewsLaunch = { releaseAt: string | null; serverNow: number };
type NewsCardState = { launch?: NewsLaunch; purchaseStatus?: ProductPurchaseStatus };

function NewsStatusCaption({ id, launch, purchaseStatus }: NewsCardState & { id: string }) {
  if (!launch && !purchaseStatus) return null;
  return (
    <div id={id} className="border-cream-line bg-paper shrink-0 border-b px-3 py-2">
      {purchaseStatus ? (
        <ProductStatusNotice status={purchaseStatus} compact />
      ) : (
        launch && <ProductLaunchCountdown {...launch} variant="badge" />
      )}
    </div>
  );
}

export interface NewsGridTexts {
  /**
   * 主卡徽章(`NEW ARRIVALS` / `新品上市`)。2026-10 老板诉求 3 后主卡已不再渲染它,
   * 字段保留为可选:一是翻回开关时无需改接口,二是它与 `ProductCard` 的 `New in`
   * 是同一句文案的登记处(messages.json 的 `home.newsBadge` 也保留未删)。
   */
  badge?: string;
  /** 可见宣传标题可暂时省略；图片替代文字独立保留商品名称。 */
  featureTitle?: string;
  featureAlt: string;
  cta: string;
  browseAll: string;
}

/**
 * 最新资讯 · 揭晓(网站文字参考&图片替换/最新资讯.psd,3250×2786)。
 *
 * PSD 布局(左 1 张大主卡 1324×2062 + 右 2×2 四张副卡 827×1007,列宽比
 * 1324:1746 = 43:57,与现网格一致):
 *  - 可选主卡标题在图片上方居中；2026-11-11 首页暂不传入宣传标题。
 *    底部黑色胶囊按钮 VIEW DETAILS(矩形3拷贝6:宽 694/1324=52.4%,
 *    高 206/2062=10.0%)。PSD 里标题上方还有一行 NEW ARRIVALS(img y6.6%),
 *    已按老板 2026-10 诉求 3 删除,但它的高度并进了可选标题 `mt`。
 *    2026-11-11 主卡按钮缩小、下移并居中，避开新图左下角的限量标识。
 *  - 副卡文字**全部移入图片底部居中的黑色胶囊按钮**(矩形3拷贝2..5:
 *    宽 525/827=63.5%,高 135/1007=13.4%),不再有图下方的文字说明。
 *
 * 字号 = PSD 图层 FontSize × transform 缩放,换算成相对所在卡片的 cqw
 * (卡片设 container-type: inline-size,随卡片宽度等比,移动端单列同样成立):
 *    主卡 大标题 127/1324=9.59cqw · 按钮字 61.6/1324=4.65cqw
 *    (已删的徽章档位 63.2/1324=4.77cqw 仍留在标题 mt 的算式里,见上)
 *    副卡 按钮字 40/827=4.84cqw
 * 字色:主卡文字黑(PSD fill 黑)、副卡按钮字白(PSD fill 白)。
 */
export function NewsGrid({
  feature,
  items,
  texts,
  locale,
}: {
  feature: { image: string; href: string } & NewsCardState;
  items: (Omit<NewsItem, "productCode"> & { href: string } & NewsCardState)[];
  texts: NewsGridTexts;
  locale: string;
}) {
  const badgeId = useId();
  const featureBadgeId = `${badgeId}-feature`;
  return (
    <div>
      {/* PSD 比例:主卡 43% / 副卡区 57%(1324:1746) */}
      <div className="grid gap-4 lg:grid-cols-[43fr_57fr] lg:gap-6">
        {/* ============ 左:大主卡(整张卡可点击,跳转到绑定的商品详情页) ============ */}
        <Reveal>
          <Link
            href={feature.href}
            aria-label={`${texts.featureAlt} — ${texts.cta}`}
            aria-describedby={feature.launch || feature.purchaseStatus ? featureBadgeId : undefined}
            className="group focus-ring rounded-card bg-cream-deep flex aspect-[3/4] flex-col overflow-hidden lg:aspect-auto lg:h-full lg:min-h-[32rem]"
            style={{ containerType: "inline-size" }}
          >
            <NewsStatusCaption
              id={featureBadgeId}
              launch={feature.launch}
              purchaseStatus={feature.purchaseStatus}
            />
            <div className="relative min-h-0 flex-1 overflow-hidden">
              <Image
                src={feature.image}
                alt={texts.featureAlt}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className={`ease-editorial object-cover transition-transform duration-500 group-hover:scale-105 ${feature.launch ? "object-top" : "object-center"}`}
                style={
                  feature.image === newsFeature.image
                    ? { objectPosition: newsFeature.objectPosition }
                    : undefined
                }
              />
              {/* PSD:文案压在图片上方、居中(不是左下角),图片本身不加暗渐变。
                窄屏文字框 14% → 8%:字号**不缩**(主卡大标题是设计定稿的 9.59cqw),
                改用更宽的文字框解决 `ROMANTICIZING EVERYDAY LIFE` 在 343px 卡宽下
                溢出(方案 #10:改文字框,不改字号)。所有 cqw 字号都带上下限,
                治"窄屏线性缩水到 7.9px"那一类(方案 §1.1 规则 2)。

                2026-10 老板诉求 3:主卡顶部的 `NEW ARRIVALS` 徽章已删除。
                它原来的占位没有被丢掉,而是**并进了大标题的上外边距** —— 这里是无
                margin 折叠的 flex column,不补的话标题会上移
                `max(11px,4.77cqw) + 3.5cqw`(375px ≈ 28px、1440px ≈ 42px),
                压到主图人物头部;老板只要求删一行字,没要求重排构图。 */}
              {texts.featureTitle && (
                <div className="absolute inset-x-0 top-0 flex flex-col items-center px-[8%] pt-[6.6%] text-center sm:px-[14%]">
                  <h3 className="font-display text-ink mt-[calc(max(11px,4.77cqw)+3.5cqw)] text-[max(30px,9.59cqw)] leading-[1.12] font-semibold tracking-tight uppercase">
                    {texts.featureTitle}
                  </h3>
                </div>
              )}
              {/* 手机保留紧凑尺寸；桌面随主卡放大，仍居中并留出限量标识。 */}
              <span className="bg-ink text-cream absolute inset-x-0 bottom-[4%] mx-auto flex h-[clamp(40px,10cqw,48px)] w-[40%] max-w-44 items-center justify-center rounded-full text-[clamp(12px,3.5cqw,16px)] leading-none font-normal tracking-[0.06em] uppercase lg:bottom-[2%] lg:h-[clamp(52px,10cqw,64px)] lg:w-[48%] lg:max-w-80 lg:text-[clamp(18px,3.5cqw,24px)]">
                {texts.cta}
              </span>
            </div>
          </Link>
        </Reveal>

        {/* ============ 右:2×2 副卡(每张可点击,跳转到各自绑定的商品详情页) ============ */}
        <div className="grid grid-cols-2 gap-4 lg:gap-6">
          {items.map((item, i) => {
            const title = locale === "zh" ? item.title.zh : item.title.en;
            const itemBadgeId = `${badgeId}-${i}`;
            const hasStatus = Boolean(item.launch || item.purchaseStatus);
            return (
              <Reveal key={item.id} delay={Math.min(i, 3) * 70}>
                <Link
                  href={item.href}
                  aria-label={hasStatus ? `${title} — ${texts.cta}` : undefined}
                  aria-describedby={hasStatus ? itemBadgeId : undefined}
                  className="group focus-ring rounded-card bg-cream-deep flex aspect-[3/4] flex-col overflow-hidden"
                  style={{ containerType: "size" }}
                >
                  <NewsStatusCaption
                    id={itemBadgeId}
                    launch={item.launch}
                    purchaseStatus={item.purchaseStatus}
                  />
                  <div className="relative min-h-0 flex-1 overflow-hidden">
                    <Image
                      src={item.image}
                      alt={title}
                      fill
                      sizes="(max-width: 1024px) 50vw, 25vw"
                      className={`ease-editorial object-cover transition-transform duration-500 group-hover:scale-105 ${item.launch ? "object-top" : ""}`}
                    />
                    {/* 各断点均按整张 3:4 卡片计算胶囊高度和底部距离。 */}
                    <span className="bg-ink text-cream absolute inset-x-0 bottom-[8.4cqh] mx-auto flex h-[max(2rem,13.4cqh)] w-[92%] items-center justify-center rounded-full px-[6cqw] text-[max(11px,4.84cqw)] leading-none font-normal tracking-[var(--tracking-10)] uppercase">
                      <span className="truncate">{title}</span>
                    </span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </div>
    </div>
  );
}
