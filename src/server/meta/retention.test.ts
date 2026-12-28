// @vitest-environment node
import { randomBytes, randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { testDb } from "../kol/test-db";
import { metaEvents, metaOrderEvidence } from "../db/schema";
import { acceptEvent, claimJobs, forgetVisitor } from "./store";
import { readRetention } from "./retention";

const now = Date.parse("2026-12-28T04:00:00Z");
const day = 86_400_000;
const key = randomBytes(32);
type Db = ReturnType<typeof testDb>;
function record(
  db: Db,
  at: number,
  name: "PageView" | "CheckoutReady" | "AddToCart" = "PageView",
  internal = false,
) {
  const visitorId = randomUUID(),
    eventId = randomUUID();
  acceptEvent(
    db,
    {
      visitorId,
      eventId,
      name,
      occurredAt: at,
      consent: true,
      pagePath: "/",
      source: internal ? { utm_medium: "internal_test" } : { ad_id: "1234" },
      data: {},
    },
    {
      key,
      origin: "https://store.test",
      now: at,
      capi: true,
      attemptId: name === "CheckoutReady" ? eventId : undefined,
    },
  );
  return { eventId, visitorId };
}
function fill(db: Db, n: number) {
  db.$client
    .prepare(
      `WITH RECURSIVE seed(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seed WHERE i < ?)
    INSERT INTO meta_events(id,visitor_hash,name,created_at,page_path,source_json,data_json,has_fbc,has_fbp,pixel_attempted,status,due_at)
    SELECT 'view-' || i, 'anon', 'PageView', ?, '/', '{}', '{}', 0,0,0,'observed',0 FROM seed`,
    )
    .run(n, now - 4 * day);
}
function paid(db: Db) {
  const at = now - 23 * day;
  const checkout = record(db, at, "CheckoutReady");
  db.insert(metaOrderEvidence)
    .values({
      orderId: "order",
      orderName: "#test",
      createdAt: at,
      updatedAt: at,
      checkedAt: at,
      attemptId: checkout.eventId,
      financialStatus: "PAID",
      canceled: false,
      test: false,
      currency: "USD",
      totalMinor: 100,
      currentMinor: 100,
      refundedMinor: 0,
    })
    .run();
  return checkout;
}

describe("marketing retention", () => {
  it("keeps the monthly sample above the old cap, even after another cleanup", () => {
    const db = testDb();
    paid(db);
    fill(db, 20000);
    record(db, now);
    claimJobs(db, now);
    expect(db.select({ n: count() }).from(metaEvents).get()?.n).toBe(20002);
    expect(db.select().from(metaOrderEvidence).get()?.orderId).toBe("order");
  });
  it("under pressure protects a paid checkout and queued jobs, discloses missing history, then honors withdrawal", () => {
    const db = testDb();
    const checkout = paid(db);
    const cart = record(db, now - 1000, "AddToCart");
    fill(db, 119998);
    record(db, now);
    expect(db.select({ n: count() }).from(metaEvents).get()?.n).toBe(119501);
    expect(claimJobs(db, now).map((j) => j.id)).toEqual([cart.eventId]);
    expect(db.select().from(metaOrderEvidence).get()?.orderId).toBe("order");
    const report = readRetention(db, { from: "2026-12-01", adId: "999" }, now);
    expect(report).toMatchObject({
      limit: 120000,
      firstView: now - 4 * day,
      partial: true,
      removedViews: 500,
      archive: [],
    });
    expect(readRetention(db, { from: "2026-12-28" }, now).removedViews).toBe(0);
    forgetVisitor(db, checkout.visitorId, key);
    expect(db.select().from(metaOrderEvidence).get()).toBeUndefined();
    expect(
      db.select().from(metaEvents).where(eq(metaEvents.id, checkout.eventId)).get(),
    ).toBeUndefined();
  }, 15000);
  it("archives expired events in anonymous Shanghai-day totals once, with no tests or withdrawn records", () => {
    const db = testDb();
    const at = Date.parse("2026-11-26T16:01:00Z");
    record(db, at, "PageView", true);
    const withdrawn = record(db, at);
    forgetVisitor(db, withdrawn.visitorId, key);
    record(db, at);
    record(db, at + 5, "CheckoutReady");
    claimJobs(db, now);
    claimJobs(db, now + 1);
    expect(db.select().from(metaEvents).all()).toHaveLength(0);
    expect(readRetention(db, {}, now).archive).toEqual([
      { day: "2026-11-27", views: 1, products: 0, carts: 0, checkouts: 1 },
    ]);
    claimJobs(db, at + 364 * day);
    expect(readRetention(db, {}, at + 364 * day).archive).toHaveLength(1);
    claimJobs(db, at + 365 * day);
    expect(readRetention(db, {}, at + 365 * day).archive).toHaveLength(0);
    expect(db.$client.prepare("select count(*) from meta_daily_volumes").pluck().get()).toBe(0);
  });
  it("keeps the exact 30-day boundary and rolls the same day up once across cleanups", () => {
    const db = testDb();
    record(db, now - 30 * day - 1);
    record(db, now - 30 * day);
    claimJobs(db, now);
    expect(db.select({ n: count() }).from(metaEvents).get()?.n).toBe(1);
    expect(readRetention(db, {}, now).archive).toEqual([]);
    claimJobs(db, now + day);
    expect(readRetention(db, {}, now + day).archive).toEqual([
      { day: "2026-11-28", views: 2, products: 0, carts: 0, checkouts: 0 },
    ]);
  });
  it("never represents a truncated or empty range as complete", () => {
    const db = testDb();
    expect(readRetention(db, {}, now)).toMatchObject({ partial: true, firstView: null });
    record(db, now - 8 * day);
    expect(readRetention(db, { from: "2026-11-28" }, now)).toMatchObject({
      partial: true,
      clipped: true,
    });
    expect(readRetention(db, {}, now)).toMatchObject({ partial: false, clipped: false });
  });
});
