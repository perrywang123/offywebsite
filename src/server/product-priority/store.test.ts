// @vitest-environment node
import { expect, it, vi } from "vitest";
import { testDb } from "@/server/kol/test-db";
import { toLiveProduct } from "@/server/catalog/live";
import { kolAudit } from "@/server/db/schema";
import { loadPriority, publishPriority } from "./store";

const item = toLiveProduct(
  {
    productId: "gid://shopify/Product/123",
    handle: "doll",
    title: "Doll",
    available: true,
    currency: "USD",
    priceCents: 9900,
    image: null,
  },
  "playful-life",
  0,
);
const edit = { revision: 0, ids: ["123"], sources: { "123": "US" } };
it("starts empty, publishes global IDs, preserves previous version, rejects stale edits and rolls back audit failures", async () => {
  const db = testDb(),
    read = vi.fn(async () => [item]);
  expect(loadPriority(db)).toEqual({ revision: 0, live: [], previous: null });
  const v1 = await publishPriority(db, edit, "test", read);
  expect(read).toHaveBeenCalledWith("US");
  expect(v1).toEqual({ revision: 1, live: ["123"], previous: [] });
  await expect(publishPriority(db, edit, "other", read)).rejects.toMatchObject({ status: 409 });
  const v2 = await publishPriority(db, { revision: 1, ids: [], sources: {} }, "test", read);
  expect(v2).toEqual({ revision: 2, live: [], previous: ["123"] });
  expect(db.select().from(kolAudit).all()).toHaveLength(2);
  db.$client.exec("DROP TABLE kol_audit");
  await expect(publishPriority(db, { ...edit, revision: 2 }, "test", read)).rejects.toThrow();
  expect(loadPriority(db)).toEqual(v2);
});
it("checks each addition in its originating market, preserves paused IDs, rejects forged inputs", async () => {
  const db = testDb();
  for (const payload of [
    { ...edit, ids: ["123", "123"] },
    { ...edit, ids: ["doll"] },
    { ...edit, sources: {} },
    { ...edit, sim: ["123"] },
    { ...edit, sources: { 123: "??" } },
  ]) {
    await expect(publishPriority(db, payload, "test", async () => [item])).rejects.toThrow();
  }
  for (const products of [
    [],
    [{ ...item, isAvailable: false }],
    [{ ...item, displayOnly: true }],
  ]) {
    await expect(publishPriority(db, edit, "test", async () => products)).rejects.toMatchObject({
      status: 400,
    });
  }
  await expect(
    publishPriority(db, edit, "test", async () => {
      throw Error("offline");
    }),
  ).rejects.toMatchObject({ status: 503 });
  expect(loadPriority(db).revision).toBe(0);
  await publishPriority(db, edit, "test", async () => [item]);
  const read = vi.fn(async () => [{ ...item, shopifyProductId: "gid://shopify/Product/124" }]);
  await publishPriority(
    db,
    { revision: 1, ids: ["124", "123"], sources: { "124": "HK" } },
    "test",
    read,
  );
  expect(read).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith("HK");
  expect(loadPriority(db).live).toEqual(["124", "123"]);
});
it("rechecks revision after an asynchronous catalog read", async () => {
  const db = testDb();
  await expect(
    publishPriority(db, edit, "second", async () => {
      await publishPriority(db, edit, "first", async () => [item]);
      return [item];
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(loadPriority(db).revision).toBe(1);
});
