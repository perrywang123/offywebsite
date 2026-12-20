// @vitest-environment node
import { expect, it, vi } from "vitest";
vi.mock("../../lib/env", () => ({
  env: { SHOPIFY_REGIONS: "US,GB,HK", SHOPIFY_TARGET_MARKETS: "US,GB,HK" },
}));
vi.mock("../shopify/catalog", () => ({ listShopifyProducts: vi.fn() }));
import { listShopifyProducts } from "../shopify/catalog";
import { getRegionalProducts, getVisibilityIndex } from "./regional";

it("retains only regional membership in the cached index and preserves each market's order", async () => {
  vi.mocked(listShopifyProducts).mockImplementation(async (_fetch, country) =>
    (country === "US" ? ["a"] : country === "GB" ? ["b", "a"] : []).map((handle) => ({
      handle,
      title: "Live",
      priceCents: 100,
      currency: "USD",
      image: null,
      available: true,
    })),
  );
  const index = await getVisibilityIndex(["US", "GB", "HK"]);
  expect(index.byCountry.get("GB")).toEqual(["b", "a"]);
  expect(await getRegionalProducts("GB", { requireComplete: true })).toEqual([
    { handle: "b", countries: ["GB"] },
    { handle: "a", countries: ["GB", "US"] },
  ]);
});

it("does not infer regional exclusivity from incomplete country probes", async () => {
  vi.mocked(listShopifyProducts).mockImplementation(async (_fetch, country) => {
    if (country === "HK") throw new Error("timeout");
    return country === "US"
      ? [
          {
            handle: "live",
            title: "Live",
            priceCents: 100,
            currency: "USD",
            image: null,
            available: true,
          },
        ]
      : [];
  });
  expect(await getRegionalProducts("US")).toEqual([]);
  await expect(getRegionalProducts("US", { requireComplete: true })).rejects.toThrow();
});
