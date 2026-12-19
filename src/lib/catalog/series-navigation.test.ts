import { expect, it } from "vitest";
import {
  defaults,
  reconcile,
  move,
  toggle,
  visible,
  seriesPool,
  seriesForProduct,
} from "./series-navigation";
const collection = (id: number, handle: string) => ({
  id: "gid://shopify/Collection/" + id,
  handle,
  title: handle,
  description: "",
});
const pool = seriesPool([
  collection(3, "offy-bags"),
  collection(2, "limited-christmas-edition"),
  collection(1, "frontpage"),
  collection(4, "merch"),
  collection(5, "princess-lady"),
]);
it("keeps original routes first, detects pending collections and protects reserved routes", () => {
  expect(pool.map((c) => c.id)).toEqual(["1", "2", "3", "4", "5"]);
  expect(pool.slice(0, 3).map((c) => c.slug)).toEqual([
    "princess-lady",
    "limited-christmas-edition",
    "offy-bags",
  ]);
  expect(pool[3].slug).not.toBe("merch");
  expect(new Set(pool.map((c) => c.slug)).size).toBe(5);
  expect(defaults(pool)).toEqual([
    { id: "1", visible: true },
    { id: "2", visible: true },
  ]);
});
it("keeps hidden positions, omits unknown IDs and never auto-enables a pending series", () => {
  const order = move([...defaults(pool), { id: "3", visible: true }], "3", 1);
  const hidden = toggle(order, "1");
  expect(visible(hidden, pool).map((c) => c.id)).toEqual(["3", "2"]);
  expect(toggle(hidden, "1")).toEqual(order);
  expect(reconcile([...hidden, ...order, { id: "88", visible: true }], pool)).toEqual(hidden);
  expect(
    visible(
      hidden.map((r) => ({ ...r, visible: false })),
      pool,
    ),
  ).toEqual([]);
});
it("links unassigned items to a newly enabled series without replacing or exposing hidden primary membership", () => {
  const bags = { slug: "offy-bags", shopifyCollectionId: collection(3, "").id };
  const product = { series: "merch" as const, shopifyCollectionIds: [bags.shopifyCollectionId] };
  expect(seriesForProduct(product, [bags])).toEqual(bags);
  expect(seriesForProduct({ ...product, series: "princess-lady" }, [bags])).toBeUndefined();
  expect(seriesForProduct(product, [])).toBeUndefined();
});
