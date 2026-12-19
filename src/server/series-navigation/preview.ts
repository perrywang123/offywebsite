import { loadOrders } from "./product-order";
import { z } from "zod";
import {
  seriesMarkets,
  seriesPool,
  reconcile,
  type SeriesMarket,
  type SeriesCatalog,
} from "@/lib/catalog/series-navigation";
import { seriesList } from "@/lib/catalog/series";
import { prioritize, priorityFacts } from "@/lib/catalog/product-priority";
import { formatPrice } from "@/lib/pricing";
import { toLiveProduct } from "@/server/catalog/live";
import { fetchSeriesPreview } from "@/server/shopify/catalog";
import { AccessError } from "@/server/kol/auth";
import type { Db } from "@/server/kol/db";
import { loadPriority } from "@/server/product-priority/store";
import { loadSeries } from "./store";

export async function readSeriesCatalog(db: Db, country: string | null): Promise<SeriesCatalog> {
  const market = z
    .enum(Object.keys(seriesMarkets) as [SeriesMarket, ...SeriesMarket[]])
    .parse(country ?? "US");
  const { entries, items, all } = await fetchSeriesPreview(market).catch(() => {
    throw new AccessError("series_unavailable", 503);
  });
  if (!entries.length) throw new AccessError("series_unavailable", 503);
  const byHandle = new Map(all.map((p) => [p.handle, p]));
  const order = new Map<string, number>();
  const pool = seriesPool(entries).map(
    ({ id, core, slug, cover, heroImage, tagline, name, collection, order: index }) => {
      const handles = items.get(collection.id)!.filter((h) => byHandle.has(h));
      if (core) for (const h of handles) if (!order.has(h)) order.set(h, index);
      return { id, core, slug, cover, heroImage, tagline, name, items: handles };
    },
  );
  // Same primary grouping and priority as All. Never derive this order from the edited rows.
  const sorted = [...new Set([...order.keys(), ...byHandle.keys()])].map((h, i) =>
    toLiveProduct(byHandle.get(h)!, seriesList[order.get(h) ?? -1]?.slug ?? "merch", i * 10),
  );
  const products = prioritize(sorted, loadPriority(db).live).map((p) => ({
    id: priorityFacts(p).id,
    handle: p.code,
    title: p.name.en,
    photo: p.images[0] ?? null,
    series: p.series,
    price: formatPrice(p.priceCents, p.currency, "en"),
    currency: p.currency,
    merch: p.series === "merch",
    status: priorityFacts(p).status,
  }));
  const { revision, live, previous } = loadSeries(db);
  return {
    market,
    pool,
    products,
    orders: loadOrders(db),
    revision,
    live: reconcile(live, pool),
    previous: previous && reconcile(previous, pool),
  };
}
