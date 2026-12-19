// @vitest-environment node
import { it, expect, vi } from "vitest";
import { testDb } from "@/server/kol/test-db";
import { kolAudit } from "@/server/db/schema";
import { loadPriority } from "@/server/product-priority/store";
import { loadSeries } from "./store";
import { loadOrder, publishOrder } from "./product-order";
const entries = ["frontpage", "limited-christmas-edition", "pending"].map((handle, i) => ({
  id: "gid://shopify/Collection/" + (i + 1),
  handle,
  title: handle,
  description: "",
}));
const read = async (market: string) => ({
  entries,
  items: new Map(
    entries.map((c, i) => [
      c.id,
      i === 0 ? (market === "TH" ? ["a", "c"] : ["a", "b"]) : ["a", "d"],
    ]),
  ),
  all: ["a", "b", "c", "d"].map((handle, i) => ({
    handle,
    productId: "gid://shopify/Product/" + (i + 1),
  })),
});
const edit = { collectionId: "1", revision: 0, ids: ["2", "1"], market: "US", sources: {} };
it("keeps independent audited ID-only versions across overlapping series, supports clear and restore", async () => {
  const db = testDb();
  expect(loadOrder(db, "1")).toEqual({ revision: 0, live: [], previous: null });
  await publishOrder(db, edit, "a", read);
  await publishOrder(db, { ...edit, collectionId: "2", ids: ["1", "4"] }, "a", read);
  expect(loadOrder(db, "1").live).toEqual(["2", "1"]);
  expect(loadOrder(db, "2").live).toEqual(["1", "4"]);
  const reset = await publishOrder(db, { ...edit, ids: [], revision: 1 }, "a", read);
  expect(reset.previous).toEqual(edit.ids);
  await publishOrder(db, { ...edit, revision: 2, market: "TH" }, "a", read);
  expect(loadOrder(db, "1")).toEqual({ revision: 3, live: edit.ids, previous: [] });
  expect(loadPriority(db).revision).toBe(0);
  expect(loadSeries(db).revision).toBe(0);
  expect(db.select().from(kolAudit).all()).toHaveLength(4);
  db.$client.exec("DROP TABLE kol_audit");
  await expect(publishOrder(db, { ...edit, revision: 3 }, "a", read)).rejects.toThrow();
  expect(loadOrder(db, "1").revision).toBe(3);
});
it("checks current membership against the source market and rejects unrelated or malformed data", async () => {
  const db = testDb();
  for (const extra of [
    { ids: ["1", "1"] },
    { ids: ["4"] },
    { ids: ["3"] },
    { ids: ["2"], collectionId: "2" },
    { collectionId: "3", ids: ["1"] },
    { collectionId: "999", ids: [] },
    { market: "XX" },
    { simulate: "2" },
  ]) {
    await expect(publishOrder(db, { ...edit, ...extra }, "a", read)).rejects.toThrow();
  }
  await expect(
    publishOrder(db, edit, "a", async () => {
      throw Error();
    }),
  ).rejects.toMatchObject({ status: 503 });
  expect(loadOrder(db, "1").revision).toBe(0);
  const next = await publishOrder(
    db,
    { ...edit, ids: ["3", "1", "2"], sources: { "3": "TH" } },
    "a",
    read,
  );
  expect(next.live).toEqual(["3", "1", "2"]);
});
it("rechecks the scoped revision inside the publication transaction", async () => {
  const db = testDb();
  await expect(
    publishOrder(db, edit, "a", async (cc) => {
      await publishOrder(db, edit, "b", read);
      return read(cc);
    }),
  ).rejects.toMatchObject({ status: 409 });
  const spy = vi.fn(read);
  await expect(publishOrder(db, edit, "a", spy)).rejects.toMatchObject({ status: 409 });
  expect(spy).not.toHaveBeenCalled();
});
