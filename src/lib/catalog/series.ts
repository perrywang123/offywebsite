import type { LocalizedString, MerchSeriesSlug, Series, SeriesSlug } from "./types";
/** Site grouping for products outside tracked Shopify collections; it has no collection route. */
export const MERCH_SERIES_SLUG: MerchSeriesSlug = "merch";
export const merchSeriesName: LocalizedString = { en: "Goods", zh: "周边" };
type SeriesConfig = { slug: SeriesSlug } & Partial<Pick<Series, "tagline" | "heroImage">> & {
    shopifyHandle: string;
    seasonal?: true;
  };

/** Routes and editorial overrides. Titles and membership come from Shopify. */
export const seriesList: SeriesConfig[] = [
  {
    slug: "princess-lady",
    shopifyHandle: "frontpage",
    tagline: { zh: "让日常浪漫起来", en: "Romanticize the everyday" },
    heroImage: "/assets/hero/hero-02.jpg",
  },
  {
    slug: "outdoor-sporty",
    shopifyHandle: "outdoor-sporty系列",
    tagline: { zh: "为球场、街头与户外而生", en: "Weekend in motion" },
    heroImage: "/assets/hero/hero-03.jpg",
  },
  {
    slug: "playful-life",
    shopifyHandle: "趣味生活系列",
    tagline: { zh: "黑皮 OFFY 的可爱日常", en: "Too cute to dress normal" },
    heroImage: "/assets/hero/hero-04.jpg",
  },
  {
    slug: "limited-christmas-edition",
    shopifyHandle: "limited-christmas-edition",
    seasonal: true,
  },
];

export const seriesMap: Record<string, SeriesConfig> = Object.fromEntries(
  seriesList.map((s) => [s.slug, s]),
);

export const coreSeriesSlugs = seriesList.filter((s) => !s.seasonal).map((s) => s.slug);
