// @vitest-environment node
import { expect, it, vi } from "vitest";
import { testDb } from "@/server/kol/test-db";
import { kolAudit } from "@/server/db/schema";
import { loadSeries, publishSeries } from "./store";
const list = ["frontpage", "offy-bags"].map((handle, i) => ({
  id: "gid://shopify/Collection/" + (i + 1),
  handle,
  title: handle,
  description: "",
}));
const read = async () => list;
const base = { id: "1", visible: true };
const edit = {
  revision: 0,
  rows: [
    { id: "2", visible: true },
    { id: "1", visible: false },
  ],
};
it("publishes the first real default as previous, audits both versions and rolls back on audit failure", async () => {
  const db = testDb();
  expect(loadSeries(db)).toEqual({ revision: 0, live: [], previous: null });
  const next = await publishSeries(db, edit, "admin", read);
  expect(next).toEqual({ revision: 1, live: edit.rows, previous: [base] });
  expect(await publishSeries(db, { revision: 1, rows: next.previous }, "admin", read)).toEqual({
    revision: 2,
    live: [base],
    previous: edit.rows,
  });
  expect(db.select().from(kolAudit).all()).toHaveLength(2);
  db.$client.exec("DROP TABLE kol_audit");
  await expect(publishSeries(db, { ...edit, revision: 2 }, "admin", read)).rejects.toThrow();
  expect(loadSeries(db).revision).toBe(2);
});
it("rejects incomplete core sets, arbitrary or duplicate ids, client facts, and failed Shopify reads", async () => {
  const db = testDb();
  for (const rows of [
    [],
    [base, base],
    [base, { id: "99", visible: true }],
    [{ ...base, slug: "hijacked" }],
    [{ ...base, visible: 1 }],
  ]) {
    await expect(publishSeries(db, { revision: 0, rows }, "test", read)).rejects.toThrow();
  }
  await expect(
    publishSeries(db, edit, "admin", async () => {
      throw Error();
    }),
  ).rejects.toMatchObject({ status: 503 });
  expect(loadSeries(db).revision).toBe(0);
});
it("checks stale versions both before and after querying Shopify", async () => {
  const db = testDb();
  await expect(
    publishSeries(db, edit, "a", async () => {
      await publishSeries(db, edit, "b", read);
      return list;
    }),
  ).rejects.toMatchObject({ status: 409 });
  const spy = vi.fn(read);
  await expect(publishSeries(db, edit, "a", spy)).rejects.toMatchObject({ status: 409 });
  expect(spy).not.toHaveBeenCalled();
});
