import { eq } from "drizzle-orm";
import { z } from "zod";
import { emptyOrder, type OrderVersion } from "@/lib/catalog/series-product-order";
import {
  seriesMarkets,
  seriesPool,
  reconcile,
  type SeriesMarket,
} from "@/lib/catalog/series-navigation";
import { getDb } from "@/server/db/client";
import { seriesProductOrder as orders } from "@/server/db/schema";
import { AccessError } from "@/server/kol/auth";
import { audit } from "@/server/kol/core";
import type { Db } from "@/server/kol/db";
import { fetchSeriesPreview, type ShopifyCollectionSummary } from "@/server/shopify/catalog";
import { loadSeries } from "./store";

const id = z.string().regex(/^[1-9]\d{0,23}$/);
const ids = z
  .array(id)
  .max(999)
  .refine((a) => new Set(a).size === a.length);
const revision = z.number().int().nonnegative();
const version = z.object({ revision, live: ids, previous: ids.nullable() });
const market = z.enum(Object.keys(seriesMarkets) as [SeriesMarket, ...SeriesMarket[]]);
const schema = z.strictObject({
  collectionId: id,
  revision,
  ids,
  market,
  sources: z.record(id, market),
});

export function loadOrder(db: Db, collectionId: string): OrderVersion {
  const row = db.select().from(orders).where(eq(orders.collectionId, collectionId)).get();
  return row ? version.parse(row) : emptyOrder;
}
export function loadOrders(db: Db): Record<string, OrderVersion> {
  return Object.fromEntries(
    db
      .select()
      .from(orders)
      .all()
      .map((r) => [r.collectionId, version.parse(r)]),
  );
}
export function publishedOrder(gid?: string) {
  const key = gid?.match(/^gid:\/\/shopify\/Collection\/([1-9]\d{0,23})$/)?.[1];
  if (!key) return [];
  try {
    return loadOrder(getDb(), key).live;
  } catch (e) {
    if (!(e instanceof Error && e.message.includes("no such table: series_product_order")))
      console.warn("[series-product-order] Cannot read local order, using current Shopify order");
    return [];
  }
}
type Read = (cc: string) => Promise<{
  entries: ShopifyCollectionSummary[];
  all: { handle: string; productId?: string }[];
  items: Map<string, string[]>;
}>;
export async function publishOrder(
  db: Db,
  input: unknown,
  adminId: string,
  read: Read = fetchSeriesPreview,
): Promise<OrderVersion> {
  const edit = schema.parse(input);
  const { collectionId } = edit;
  const current = loadOrder(db, collectionId);
  const conflict = () => new AccessError("series_order_changed", 409);
  const invalid = () => new AccessError("series_order_invalid", 400);
  if (current.revision !== edit.revision) throw conflict();
  // Absent IDs can survive regional edits and rollback, but cannot introduce new memberships.
  const retained = new Set([...current.live, ...(current.previous ?? [])]);
  const groups = new Map<SeriesMarket, string[]>([[edit.market, []]]);
  for (const key of edit.ids) {
    if (retained.has(key)) continue;
    const source = edit.sources[key] ?? edit.market;
    const group = groups.get(source) ?? [];
    group.push(key);
    groups.set(source, group);
  }
  const pools = await Promise.all(
    [...groups].map(async ([cc, keys]) => {
      const { entries, all, items } = await read(cc).catch(() => {
        throw new AccessError("series_unavailable", 503);
      });
      const pool = seriesPool(entries);
      const entry = pool.find((c) => c.id === collectionId);
      if (!entry) throw invalid();
      const members = new Set(items.get(entry.collection.id));
      const allowed = new Set(all.filter((p) => members.has(p.handle)).map((p) => p.productId));
      if (keys.some((key) => !allowed.has("gid://shopify/Product/" + key))) throw invalid();
      return pool;
    }),
  );
  return db.transaction(
    (tx) => {
      if (loadOrder(tx, collectionId).revision !== edit.revision) throw conflict();
      if (!reconcile(loadSeries(tx).live, pools[0]).some((r) => r.id === collectionId))
        throw invalid();
      const next = { revision: edit.revision + 1, live: edit.ids, previous: current.live };
      tx.insert(orders)
        .values({ collectionId, ...next })
        .onConflictDoUpdate({ target: orders.collectionId, set: next })
        .run();
      audit(tx, adminId, "series_product_order.publish", collectionId, {
        revision: next.revision,
        count: next.live.length,
      });
      return next;
    },
    { behavior: "immediate" },
  );
}
