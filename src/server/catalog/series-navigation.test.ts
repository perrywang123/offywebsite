// @vitest-environment node
import { it, expect, vi } from "vitest";
import { getLiveSeriesList, getLiveProductsBySeries } from "./live";
const mocks = vi.hoisted(() => ({
  publishedSeries: vi.fn(),
  fetchShopifyCollections: vi.fn(),
  fetchShopifyCollectionProducts: vi.fn(),
}));
vi.mock("../series-navigation/store", () => ({ publishedSeries: mocks.publishedSeries }));
vi.mock("../shopify/catalog", () => mocks);
it("visibility affects navigation only, dynamic routes use current Shopify data and unapproved routes are rejected", async () => {
  const rows = ["frontpage", "offy-bags", "featured", "limited-christmas-edition"].map(
    (handle, i) => ({
      id: "gid://shopify/Collection/" + (i + 1),
      handle,
      title: handle,
      description: "",
    }),
  );
  mocks.fetchShopifyCollections.mockResolvedValue(rows);
  mocks.publishedSeries.mockReturnValue([
    { id: "2", visible: true },
    { id: "1", visible: false },
    { id: "4", visible: true },
  ]);
  expect((await getLiveSeriesList()).map((s) => s.slug)).toEqual([
    "offy-bags",
    "limited-christmas-edition",
  ]);
  expect((await getLiveSeriesList(true)).find((s) => s.slug === "princess-lady")).toMatchObject({
    hidden: true,
  });
  mocks.fetchShopifyCollectionProducts.mockResolvedValue([]);
  await getLiveProductsBySeries("offy-bags", "TH");
  expect(mocks.fetchShopifyCollectionProducts).toHaveBeenCalledWith("offy-bags", "TH");
  await expect(getLiveProductsBySeries("featured", "TH")).rejects.toThrow();
  expect(mocks.fetchShopifyCollectionProducts).toHaveBeenCalledTimes(1);
  mocks.fetchShopifyCollections.mockResolvedValue(rows.slice(2));
  expect((await getLiveSeriesList()).map((s) => s.slug)).toEqual(["limited-christmas-edition"]);
});
