import { z } from "zod";
import { eq } from "drizzle-orm";
import { seriesPool, reconcile, type SeriesVersion } from "@/lib/catalog/series-navigation";
import { seriesNavigation } from "@/server/db/schema";
import { getDb } from "@/server/db/client";
import { AccessError } from "@/server/kol/auth";
import { audit } from "@/server/kol/core";
import type { Db } from "@/server/kol/db";
import { fetchShopifyCollections } from "@/server/shopify/catalog";

const rows = z
  .array(z.strictObject({ id: z.string().regex(/^[1-9]\d{0,23}$/), visible: z.boolean() }))
  .max(999)
  .refine((list) => new Set(list.map((r) => r.id)).size === list.length);
const revision = z.number().int().nonnegative();
const version = z.object({ revision, live: rows, previous: rows.nullable() });
const inputSchema = z.strictObject({ revision, rows });

export function loadSeries(db: Db): SeriesVersion {
  const row = db.select().from(seriesNavigation).where(eq(seriesNavigation.id, 1)).get();
  return row ? version.parse(row) : { revision: 0, live: [], previous: null };
}
export function publishedSeries() {
  try {
    return loadSeries(getDb()).live;
  } catch (e) {
    // Older local databases have no overrides before the additive migration.
    if (e instanceof Error && e.message.includes("no such table: series_navigation")) return [];
    throw e;
  }
}
export async function publishSeries(
  db: Db,
  input: unknown,
  adminId: string,
  read = fetchShopifyCollections,
): Promise<SeriesVersion> {
  const edit = inputSchema.parse(input);
  const current = loadSeries(db);
  if (current.revision !== edit.revision) throw new AccessError("series_changed", 409);
  const pool = await read()
    .then(seriesPool)
    .catch(() => {
      throw new AccessError("series_unavailable", 503);
    });
  const ids = new Set(edit.rows.map((row) => row.id));
  if (
    !pool.length ||
    pool.some((c) => c.core && !ids.has(c.id)) ||
    edit.rows.some((row) => !pool.some((c) => c.id === row.id))
  )
    throw new AccessError("series_invalid", 400);
  const next = {
    revision: edit.revision + 1,
    live: edit.rows,
    previous: reconcile(current.live, pool),
  };
  return db.transaction(
    (tx) => {
      if (loadSeries(tx).revision !== edit.revision) throw new AccessError("series_changed", 409);
      tx.insert(seriesNavigation)
        .values({ id: 1, ...next })
        .onConflictDoUpdate({ target: seriesNavigation.id, set: next })
        .run();
      audit(tx, adminId, "series_navigation.publish", "1", {
        revision: next.revision,
        count: next.live.length,
        visible: next.live.filter((row) => row.visible).length,
      });
      return next;
    },
    { behavior: "immediate" },
  );
}
