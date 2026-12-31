// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { env } from "@/lib/env";
import { metaEvents } from "../db/schema";
import { testDb } from "../kol/test-db";
import { metaAdminGet } from "./admin";
import * as runtime from "./runtime";

const now = Date.parse("2026-12-30T12:00:00+08:00");
const original = { ...env };
afterEach(() => {
  Object.assign(env, original);
  vi.restoreAllMocks();
});
function replica(prepare = true) {
  vi.spyOn(Date, "now").mockReturnValue(now);
  env.OFFY_RUNTIME_ROLE = "admin";
  env.OFFY_SPLIT_ADMIN = "true";
  env.META_CAPI_ENABLED = "false";
  const db = testDb();
  vi.spyOn(runtime, "getMetaDb").mockReturnValue(db);
  if (prepare) {
    db.$client.exec(
      "CREATE TABLE split_peer(id INTEGER PRIMARY KEY, peer TEXT, heartbeat INTEGER, caught_up INTEGER, permit TEXT DEFAULT 'active');",
    );
    db.$client
      .prepare("INSERT INTO split_peer(id,peer,heartbeat,caught_up) VALUES (1,'source',?,?)")
      .run(now - 1000, now - 1000);
  }
  return db;
}
async function config() {
  const request = new Request(
    "https://admin.example/api/admin/kol/meta?from=2026-12-24&to=2026-12-24&adId=1234567&includeTests=true",
  );
  const res = await metaAdminGet(request, ["meta"]);
  expect(res.headers.get("cache-control")).toContain("no-store");
  return (await res.json()).config;
}
it("summarizes storefront receipts independently of admin filters without writing or leaking rows", async () => {
  const db = replica();
  function add(status: string, extra: Partial<typeof metaEvents.$inferInsert> = {}) {
    db.insert(metaEvents)
      .values({
        id: crypto.randomUUID(),
        name: "AddToCart",
        status,
        createdAt: now - 5000,
        sentAt: status === "sent" ? now - 3000 : null,
        visitorHash: "visitor-secret",
        pagePath: "/",
        sourceJson: "{}",
        dataJson: "{}",
        hasFbp: false,
        hasFbc: false,
        pixelAttempted: true,
        dueAt: now,
        payload: "hidden",
        ...extra,
      })
      .run();
  }
  for (const s of [
    "sent",
    "pending",
    "sending",
    "failed",
    "unconfigured",
    "suppressed",
    "observed",
  ])
    add(s);
  add("sent", { createdAt: now - 86400001 });
  add("sent", { createdAt: now + 1 });
  add("sent", { sentAt: null });
  add("sent", { sentAt: now + 5000 });
  add("sent", { sourceJson: '{"utm_medium":"INTERNAL_TEST"}' });
  add("sent", { sourceJson: '{"utm_source":"offy_validation"}' });
  for (const name of ["CheckoutReady", "Purchase", "InitiateCheckout", "PageView"])
    add("sent", { name });
  db.$client.pragma("query_only = ON");
  const result = await config();
  expect(result.capi).toBeNull();
  expect(result.sender).toEqual({
    state: "synced",
    syncedAt: now - 1000,
    total: 7,
    sent: 1,
    pending: 2,
    failed: 1,
    unconfigured: 1,
    unverified: 2,
    lastReceiptAt: now - 3000,
  });
});
it("distinguishes a caught-up idle replica from absent replication metadata", async () => {
  replica(false);
  expect((await config()).sender).toEqual({ state: "unconfirmed" });
  const db = replica();
  expect((await config()).sender).toMatchObject({
    state: "synced",
    total: 0,
    sent: 0,
    lastReceiptAt: null,
  });
  db.$client.exec("DELETE FROM split_peer");
  expect((await config()).sender).toEqual({ state: "unconfirmed" });
});
it.each([
  [now - 60001, now - 60001, "active"],
  [now - 1000, now - 2000, "active"],
  [now + 1, now + 1, "active"],
  [now, now, "frozen"],
  [null, null, "active"],
  [now, null, "active"],
])("withholds results if the peer is not current (%s %s %s)", async (heartbeat, caught, permit) => {
  const db = replica();
  db.$client
    .prepare("UPDATE split_peer SET heartbeat=?,caught_up=?,permit=?")
    .run(heartbeat, caught, permit);
  expect(await config()).toMatchObject({ capi: null, sender: { state: "unconfirmed" } });
});
it("never assumes rollback or shadow data is live or suppresses the local sender switch", async () => {
  replica();
  env.OFFY_SPLIT_ADMIN = "rollback";
  expect((await config()).sender).toEqual({ state: "unconfirmed" });
  env.OFFY_SPLIT_ADMIN = "false";
  env.OFFY_RUNTIME_ROLE = "shadow";
  expect((await config()).sender).toEqual({ state: "unconfirmed" });
  env.OFFY_RUNTIME_ROLE = "combined";
  expect(await config()).toMatchObject({ capi: false, sender: null });
});
