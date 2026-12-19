import { it, expect } from "vitest";
import { arrange, move, priorityFacts, prioritize } from "./product-priority";
import { toLiveProduct } from "@/server/catalog/live";

const doll = (n: number) =>
  toLiveProduct(
    {
      productId: "gid://shopify/Product/" + n,
      title: "Item " + n,
      handle: "code-" + n,
      priceCents: 4590,
      currency: "USD",
      image: null,
      available: true,
    },
    "princess-lady",
    0,
  );
const catalog = [
  doll(1),
  { ...doll(2), purchaseStatus: { kind: "restocking" as const } },
  doll(3),
  { ...doll(4), isAvailable: false },
  { ...doll(5), isUpcoming: true },
  { ...doll(6), code: "swan-princess" },
  { ...doll(7), priceCents: 0 },
  { ...doll(8), displayOnly: true },
  { ...doll(9), series: "merch" as const },
  { ...doll(10), purchaseStatus: { kind: "on-hold" as const } },
];
const order = ["404", "5", "9", "4", "6", "8", "7", "10", "3", "3", "2"];
it("promotes only eligible IDs, including pre-orders, without mutating or changing membership", () => {
  const result = prioritize(catalog, order);
  expect(result).toEqual([catalog[2], catalog[1], catalog[0], ...catalog.slice(3)]);
  expect(catalog[0].code).toBe("code-1");
  expect(prioritize(catalog, [])).toEqual(catalog);
  expect(prioritize([], order)).toEqual([]);
  expect(prioritize(catalog.slice(0, 2), order)[0]).toBe(catalog[1]);
  expect(prioritize([doll(1), { ...doll(3), code: "renamed" }], order)[0].code).toBe("renamed");
});
it("uses identical eligibility in preview and resumes after sale or market changes", () => {
  const facts = catalog.map(priorityFacts);
  expect(arrange(facts, order, ["3"]).active).toEqual(["2"]);
  expect(arrange(facts, order).active).toEqual(["3", "2"]);
  expect(arrange(facts, order).items).toEqual(prioritize(catalog, order).map(priorityFacts));
  expect(arrange(facts, order).roster).toHaveLength(9);
  expect(prioritize([doll(1), doll(4)], order)[0].code).toBe("code-4");
});
it("moves in both directions, bounds typed ranks and avoids inserting unknown IDs", () => {
  const list = ["1", "2", "3"];
  expect(move(list, "1", 5)).toEqual(["2", "3", "1"]);
  expect(move(list, "3", 0)).toEqual(["3", "1", "2"]);
  expect(move(list, "4", 1)).toEqual(list);
});
