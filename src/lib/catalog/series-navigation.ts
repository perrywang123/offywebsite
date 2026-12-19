import type { OrderVersion } from "./series-product-order";
import { seriesList, seriesMap } from "./series";
import { markets, type PriorityItem } from "./product-priority";
import type { Product, Series } from "./types";
import type { ShopifyCollectionSummary } from "@/server/shopify/catalog";

export type SeriesRow = { id: string; visible: boolean };
export type SeriesVersion = { revision: number; live: SeriesRow[]; previous: SeriesRow[] | null };
export type SeriesEntry = {
  id: string;
  slug: string;
  core: boolean;
  name: string;
  cover: string;
  heroImage: string;
  tagline: string;
  items: string[];
};
export const seriesMarkets = {
  US: markets.US,
  TH: "泰国",
  CN: markets.CN,
  HK: markets.HK,
  GB: markets.GB,
  SG: markets.SG,
};
export type SeriesMarket = keyof typeof seriesMarkets;
export type PreviewProduct = Pick<
  PriorityItem,
  "id" | "handle" | "title" | "photo" | "price" | "currency" | "merch" | "status"
> & { series: string };
export type SeriesCatalog = SeriesVersion & {
  market: SeriesMarket;
  pool: SeriesEntry[];
  products: PreviewProduct[];
  orders: Record<string, OrderVersion>;
};

const editorial: Record<string, string> = {
  "princess-lady": "/assets/hero/hero-princess.jpg",
  "outdoor-sporty": "/assets/hero/hero-streetwear.jpg",
  "playful-life": "/assets/hero/hero-dressup.jpg",
};
export const overviewCover = (s: Pick<Series, "slug" | "heroImage">) =>
  Object.hasOwn(editorial, s.slug) ? editorial[s.slug] : s.heroImage;

// Keep legacy route aliases. Reserve an ID namespace for ambiguous or unsafe handles.
function route(handle: string, id: string) {
  return handle !== "merch" &&
    !Object.hasOwn(seriesMap, handle) &&
    !handle.startsWith("offy-id-") &&
    /^[\p{L}\p{N}_-]+$/u.test(handle)
    ? handle
    : "offy-id-" + id;
}
export function seriesPool(collections: ShopifyCollectionSummary[]) {
  const pool = collections.map((c) => {
    const index = seriesList.findIndex((s) => s.shopifyHandle === c.handle);
    const cfg = seriesList[index];
    const id = c.id.slice("gid://shopify/Collection/".length);
    const slug = cfg?.slug ?? route(c.handle, id);
    const heroImage = cfg?.heroImage ?? c.image?.url ?? "/assets/hero/hero-brand.jpg";
    return {
      id,
      slug,
      core: !!cfg,
      order: index < 0 ? seriesList.length : index,
      name: c.title,
      tagline: cfg?.tagline?.en ?? c.description?.trim() ?? "",
      cover: overviewCover({ slug, heroImage }),
      heroImage,
      collection: c,
    };
  });
  if (
    new Set(pool.map((c) => c.id)).size !== pool.length ||
    new Set(pool.map((c) => c.slug)).size !== pool.length
  )
    throw Error("duplicate_series");
  return pool.sort((a, b) => a.order - b.order);
}
type Entry = Pick<SeriesEntry, "id" | "core">;
export const defaults = (pool: Entry[]): SeriesRow[] =>
  pool.filter((c) => c.core).map(({ id }) => ({ id, visible: true }));
export function reconcile(rows: SeriesRow[], pool: Entry[]) {
  const ids = new Set(pool.map((c) => c.id));
  return [...rows, ...defaults(pool)].filter((row) => ids.delete(row.id));
}
export function visible<T extends Entry>(rows: SeriesRow[], pool: T[]) {
  const byId = new Map(pool.map((c) => [c.id, c]));
  return rows.flatMap((r) => {
    const entry = byId.get(r.id);
    return entry && r.visible ? [entry] : [];
  });
}
export function move(rows: SeriesRow[], id: string, rank: number) {
  const next = rows.slice(),
    i = next.findIndex((r) => r.id === id);
  if (i < 0 || !Number.isInteger(rank)) return rows;
  const [row] = next.splice(i, 1);
  next.splice(Math.max(0, rank - 1), 0, row);
  return next;
}
export const toggle = (rows: SeriesRow[], id: string) =>
  rows.map((row) => (row.id === id ? { id, visible: !row.visible } : row));
export const same = (a: SeriesRow[], b: SeriesRow[]) =>
  a.length === b.length && a.every((r, i) => r.id === b[i].id && r.visible === b[i].visible);
export function seriesForProduct<T extends Pick<Series, "slug" | "shopifyCollectionId">>(
  p: Pick<Product, "series" | "shopifyCollectionIds">,
  list: T[],
) {
  return p.series === "merch"
    ? list.find(
        (s) => s.shopifyCollectionId && p.shopifyCollectionIds?.includes(s.shopifyCollectionId),
      )
    : list.find((s) => s.slug === p.series);
}
