import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notInArray,
  sql,
  type SQL,
} from "drizzle-orm";
import type { Db } from "../kol/db";
import { metaDailyVolumes, metaEvents, metaOrderEvidence } from "../db/schema";
import { evidenceRange, labelledTest, type EvidenceFilter } from "./filters";

const DAY = 86_400_000;
const detailMs = 30 * DAY;
// Inclusive calendar window: today in Shanghai and the previous 364 days.
const archiveMs = (365 - 1) * DAY;
const limit = 120_000;
const shanghaiDay = (at: number) => new Date(at + 8 * 3600000).toISOString().slice(0, 10);

/** Also run without Shopify credentials, so order evidence cannot outlive consented observations. */
export function pruneOrderEvidence(db: Db, now = Date.now()) {
  const retained = db
    .select({ id: metaEvents.attemptId })
    .from(metaEvents)
    .where(and(isNotNull(metaEvents.attemptId), gte(metaEvents.createdAt, now - detailMs)));
  db.delete(metaOrderEvidence).where(notInArray(metaOrderEvidence.attemptId, retained)).run();
  db.delete(metaOrderEvidence)
    .where(lt(metaOrderEvidence.createdAt, now - detailMs))
    .run();
}

// Tally only the rows about to leave the detail window, in the same transaction as
// their deletion. Revocation deletes directly and never calls this function.
function archiveAndRemove(tx: Db, where: SQL, pressure: boolean) {
  const day = sql<string>`date(${metaEvents.createdAt} / 1000, 'unixepoch', '+8 hours')`;
  const volumes = tx
    .select({
      day,
      views: sql<number>`sum(${metaEvents.name} = 'PageView')`,
      products: sql<number>`sum(${metaEvents.name} = 'ViewContent')`,
      carts: sql<number>`sum(${metaEvents.name} = 'AddToCart')`,
      checkouts: sql<number>`sum(${metaEvents.name} = 'CheckoutReady')`,
      removedViews: pressure ? count() : sql<number>`0`,
    })
    .from(metaEvents)
    .where(
      and(
        where,
        sql`not ${labelledTest}`,
        inArray(metaEvents.name, ["PageView", "ViewContent", "AddToCart", "CheckoutReady"]),
      ),
    )
    .groupBy(day)
    .all();
  for (const row of volumes) {
    tx.insert(metaDailyVolumes)
      .values(row)
      .onConflictDoUpdate({
        target: metaDailyVolumes.day,
        set: {
          views: sql`${metaDailyVolumes.views} + excluded.views`,
          products: sql`${metaDailyVolumes.products} + excluded.products`,
          carts: sql`${metaDailyVolumes.carts} + excluded.carts`,
          checkouts: sql`${metaDailyVolumes.checkouts} + excluded.checkouts`,
          removedViews: sql`${metaDailyVolumes.removedViews} + excluded.removed_views`,
        },
      })
      .run();
  }
  tx.delete(metaEvents).where(where).run();
}

/** Called inside the existing ingestion/worker transaction. */
export function pruneObservations(tx: Db, now: number, makeRoom = false) {
  archiveAndRemove(tx, lt(metaEvents.createdAt, now - detailMs), false);
  tx.delete(metaDailyVolumes)
    .where(lt(metaDailyVolumes.day, shanghaiDay(now - archiveMs)))
    .run();
  if (!makeRoom || tx.select({ n: count() }).from(metaEvents).get()!.n < limit) return;
  // Never make a recently accepted request replayable, or delete payment links
  // or pending, in-flight or already delivered jobs because of browsing volume.
  const ids = tx
    .select({ id: metaEvents.id })
    .from(metaEvents)
    .where(
      and(
        inArray(metaEvents.name, ["PageView", "ViewContent"]),
        eq(metaEvents.status, "observed"),
        isNull(metaEvents.attemptId),
        lt(metaEvents.createdAt, now - 5 * 60_000),
      ),
    )
    .orderBy(asc(metaEvents.createdAt))
    .limit(500)
    .all();
  if (!ids.length) throw new Error("observation_capacity");
  archiveAndRemove(
    tx,
    inArray(
      metaEvents.id,
      ids.map((r) => r.id),
    ),
    true,
  );
}

/** Store-wide history, independent of the selected ad, never added to a filtered funnel. */
export function readRetention(db: Db, filter: EvidenceFilter, now = Date.now()) {
  const range = evidenceRange(filter, now);
  const firstView =
    db
      .select({ at: metaEvents.createdAt })
      .from(metaEvents)
      .where(
        and(
          eq(metaEvents.name, "PageView"),
          gte(metaEvents.createdAt, now - detailMs),
          lte(metaEvents.createdAt, now),
          sql`not ${labelledTest}`,
        ),
      )
      .orderBy(asc(metaEvents.createdAt))
      .limit(1)
      .get()?.at ?? null;
  const clipped = !!filter.from && Date.parse(filter.from + "T00:00:00+08:00") < now - detailMs;
  const rows = db
    .select()
    .from(metaDailyVolumes)
    .where(gte(metaDailyVolumes.day, shanghaiDay(now - archiveMs)))
    .orderBy(desc(metaDailyVolumes.day))
    .all();
  const removedViews = rows
    .filter((r) => r.day >= shanghaiDay(range.from) && r.day <= shanghaiDay(range.to - 1))
    .reduce((total, row) => total + row.removedViews, 0);
  // Do not mix a still-open day (or data removed early under pressure) with expired days.
  const archive = rows
    .filter((r) => r.day < shanghaiDay(now - detailMs))
    .map(({ day, views, products, carts, checkouts }) => ({
      day,
      views,
      products,
      carts,
      checkouts,
    }));
  return {
    limit,
    firstView,
    clipped,
    removedViews,
    archive,
    partial:
      clipped ||
      removedViews > 0 ||
      firstView === null ||
      shanghaiDay(firstView) > shanghaiDay(range.from) ||
      firstView >= range.to,
  };
}
