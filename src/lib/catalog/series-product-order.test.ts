import { expect, it } from "vitest";
import { arrangeSeries, mergeSlots } from "./series-product-order";
const products = [
  { id: "a", status: "hold" },
  { id: "b", status: "pre" },
  { id: "c", status: "soon" },
  { id: "d", status: "sold" },
  { id: "e", status: "sale" },
] as const;
it("keeps upstream order immutable, appends unseen members, then partitions sold and on hold", () => {
  const sort = (ids: string[], sim?: string) =>
    arrangeSeries(products, ids, (p) => p, sim).map((p) => p.id);
  expect(sort([])).toEqual(["b", "c", "e", "a", "d"]);
  const ids = ["d", "missing", "e", "c"];
  expect(sort(ids)).toEqual(["e", "c", "b", "d", "a"]);
  expect(sort(ids, "e")).toEqual(["c", "b", "d", "e", "a"]);
  expect(sort(ids)[0]).toBe("e");
  expect(products.map((p) => p.id)).toEqual(["a", "b", "c", "d", "e"]);
  expect(arrangeSeries(products, ids, (p) => p, undefined, true).map((p) => p.id)).toEqual([
    "d",
    "e",
    "c",
    "a",
    "b",
  ]);
});
it("retains unavailable IDs in their saved slots across regional edits", () => {
  const order = ["1", "2", "3", "4"];
  expect(mergeSlots(order, ["4", "1", "3", "5"])).toEqual(["4", "2", "1", "3", "5"]);
  expect(mergeSlots([], ["4", "1"])).toEqual(["4", "1"]);
  expect(mergeSlots(order, [])).toEqual(order);
});
