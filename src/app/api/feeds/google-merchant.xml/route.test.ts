// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("@/lib/env", () => ({
  shopifyOrigin: () => "https://fixture.myshopify.com",
  env: {
    SITE_URL: "https://isoffy.com",
    SHOPIFY_API_VERSION: "2026-07",
    SHOPIFY_STORE_DOMAIN: "fixture.myshopify.com",
    SHOPIFY_STOREFRONT_TOKEN: "fixture",
  },
}));
const fetcher = vi.fn();
const end = { hasNextPage: false, endCursor: null };
const item = (
  n = 1,
  extra: Record<string, unknown> = {},
  variant: Record<string, unknown> = {},
) => ({
  id: "gid://shopify/Product/" + n,
  handle: "doll-" + n,
  title: "MINT & ICE",
  tags: [],
  seo: null,
  description: "Fresh & bright.",
  descriptionHtml:
    "<p>*Estimated delivery within 10–15 calendar days of placing your order.</p><p>Fresh &amp; bright.</p>",
  availableForSale: true,
  comingSoon: null,
  releaseDate: null,
  displayOnly: null,
  productStatus: null,
  expectedShipDate: null,
  mpn: null,
  images: {
    nodes: Array.from({ length: 10 }, (_, i) => ({
      url: "https://cdn.shopify.com/s/files/" + i + ".jpg?v=1&width=2000",
    })),
  },
  collections: { nodes: [{ handle: "frontpage" }], pageInfo: end },
  variants: {
    nodes: [
      {
        id: "gid://shopify/ProductVariant/" + n,
        sku: "internal",
        barcode: null,
        availableForSale: true,
        price: { amount: "49.9", currencyCode: "USD" },
        ...variant,
      },
    ],
  },
  ...extra,
});
const data = (
  nodes: unknown[],
  country = "US",
  currency = "USD",
  pageInfo: { hasNextPage: boolean; endCursor: string | null } = end,
) =>
  Response.json({
    data: {
      localization: { country: { isoCode: country, currency: { isoCode: currency } } },
      products: { nodes, pageInfo },
    },
  });
const get = (query = "") =>
  GET(new Request("https://isoffy.com/api/feeds/google-merchant.xml" + query));
const metafield = (value: string, type = "single_line_text_field") => ({ type, value });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T09:00:00Z"));
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
it("reads all live pages, escapes RSS, strips shipping copy, carries exact price and real IDs without account shipping overrides", async () => {
  fetcher
    .mockResolvedValueOnce(data([item()], "US", "USD", { hasNextPage: true, endCursor: "next" }))
    .mockResolvedValueOnce(
      data([
        item(
          2,
          {
            title: "Daydreaming Tote Bag",
            collections: { nodes: [], pageInfo: end },
            availableForSale: false,
            mpn: { value: "TO-4" },
          },
          { barcode: "4006381333931" },
        ),
      ]),
    );
  const res = await get();
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toMatch(/application\/xml; charset=utf-8/i);
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  const body = await res.text();
  expect(body).toContain('xmlns:g="http://base.google.com/ns/1.0"');
  expect(body.match(/<item>/g)).toHaveLength(2);
  for (const field of [
    "id>1",
    "title>MINT &amp; ICE Plush Bag Charm",
    "description>Fresh &amp; bright.",
    "price>49.90 USD",
    "link>https://isoffy.com/products/doll-1?country=US",
    "brand>is.offy",
    "condition>new",
    "custom_label_0>princess-lady",
    "google_product_category>1259",
    "google_product_category>3032",
    "product_type>Tote Bags",
    "availability>in_stock",
    "availability>out_of_stock",
    "gtin>4006381333931",
    "mpn>TO-4",
  ])
    expect(body).toContain("<g:" + field + "<");
  expect(body).toContain(".jpg?v=1&amp;width=2000");
  expect(body.match(/<g:additional_image_link>/g)).toHaveLength(18);
  expect(body.match(/<g:identifier_exists>no/g)).toHaveLength(1);
  expect(body).not.toMatch(/Estimated delivery|internal|<g:shipping|availability_date/);
  const req = fetcher.mock.calls[1][1];
  expect(req.cache).toBe("no-store");
  expect(JSON.parse(req.body).variables.after).toBe("next");
  expect(JSON.parse(req.body).query).toMatch(/query MerchantProducts.*country:\s*US/);
  expect(req.body).not.toContain("mutation");
});
it.each(["?country=", "?country=fr", "?country=US&country=GB", "?country=US%20"])(
  "rejects %s before Shopify",
  async (q) => {
    expect((await get(q)).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  },
);
it.each(["US", "CA", "GB", "AU", "NZ", "SG", "MY", "TH", "HK"])(
  "locks the %s offer to verified Shopify context",
  async (cc) => {
    const currency = {
      US: "USD",
      CA: "CAD",
      GB: "GBP",
      SG: "SGD",
      AU: "AUD",
      NZ: "AUD",
      HK: "HKD",
      TH: "THB",
      MY: "MYR",
    }[cc]!;
    fetcher.mockResolvedValueOnce(
      data([item(1, {}, { price: { amount: "35", currencyCode: currency } })], cc, currency),
    );
    const body = await (await get("?country=" + cc.toLowerCase())).text();
    expect(body).toContain("35.00 " + currency);
    expect(body).toContain("?country=" + cc);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).query).toContain("country: " + cc);
  },
);
it("excludes gifts, display-only, drafts, previews, holds, non-offers and unverified identifiers, uses dated backorders only", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const restock = (day?: string) => ({
    productStatus: metafield("Restocking"),
    expectedShipDate: day ? metafield(day, "date") : null,
  });
  fetcher.mockResolvedValueOnce(
    data([
      item(1, restock("2027-01-07")),
      item(2, restock()),
      item(3, restock("2025-01-07")),
      item(4, restock("2028-01-07")),
      item(5, { handle: "untitled-x" }),
      item(6, { handle: "offy-illustrated-tote-bag" }),
      item(7, { handle: "swan-princess" }),
      item(8, { displayOnly: metafield("true", "boolean") }),
      item(9, { productStatus: metafield("on hold") }),
      item(10, { comingSoon: metafield("true", "boolean") }),
      item(11, { images: { nodes: [] } }),
      item(12, {}, { price: { amount: "0", currencyCode: "USD" } }),
      item(13, { variants: { nodes: [] } }),
      item(14, {}, { id: "bad" }),
      item(15, {}, { barcode: "4006381333932" }),
      item(16, { description: "", descriptionHtml: "" }),
      item(18, { productStatus: metafield("on-hold") }),
      item(17, { title: "Keychain", collections: { nodes: [], pageInfo: end } }),
    ]),
  );
  const body = await (await get()).text();
  expect(body.match(/<item>/g)).toHaveLength(1);
  expect(body).toContain("<g:availability>backorder</g:availability>");
  expect(body).toContain("<g:availability_date>2027-01-07T00:00:00Z</g:availability_date>");
});
it("never reuses a good response or exposes partial data on upstream, context, pagination or completeness failure", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  fetcher.mockResolvedValueOnce(data([item()]));
  expect((await get()).status).toBe(200);
  const more = () => data([item()], "US", "USD", { hasNextPage: true, endCursor: "stuck" });
  for (const responses of [
    [data([])],
    [data([item(), item()])],
    [data([item()], "GB")],
    [data([item()], "US", "CAD")],
    [data([item(1, { productStatus: undefined })])],
    [data([item(1, { handle: "untitled-x" })])],
    [data([item(1, {}, { price: { amount: "49", currencyCode: "CAD" } })])],
    [more(), more()],
    [more(), Response.json({ errors: [{ message: "sensitive" }] })],
    [new Response(null, { status: 500 })],
  ]) {
    for (const response of responses) fetcher.mockResolvedValueOnce(response);
    const res = await get();
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(await res.text()).not.toMatch(/sensitive|<item>|<rss/);
  }
});

it("omits legacy attachment boilerplate and invalid XML characters without cutting a Unicode title", async () => {
  fetcher.mockResolvedValueOnce(
    data([
      item(1, {
        seo: { title: "x".repeat(149) + "🌸more" },
        descriptionHtml:
          "<p>Wild\u0000 day</p><p>*All outfits and glasses are securely attached and are not removable.</p>",
      }),
    ]),
  );
  const body = await (await get()).text();
  expect(body).toContain("<g:description>Wild day</g:description>");
  expect(body).toContain("x".repeat(149) + "🌸</g:title>");
});

it.each(["GB", "SG"])("fails closed on a complete USD fallback for %s", async (country) => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  fetcher.mockResolvedValueOnce(data([item()], country, "USD"));
  const res = await get("?country=" + country);
  expect(res.status).toBe(503);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.text()).not.toContain("<rss");
});

it.each(["preorder", "Pre-order"])(
  "uses a dated preorder for an explicitly orderable first release (%s)",
  async (status) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const order = {
      productStatus: metafield(status),
      expectedShipDate: metafield("2027-01-07", "date"),
    };
    fetcher.mockResolvedValueOnce(
      data([
        item(1, order),
        item(2, { ...order, expectedShipDate: null }),
        item(3, { ...order, comingSoon: metafield("true", "boolean") }),
        item(4, { ...order, expectedShipDate: metafield("2025-10-07", "date") }),
      ]),
    );
    const body = await (await get()).text();
    expect(body.match(/<item>/g)).toHaveLength(1);
    expect(body).toContain("<g:availability>preorder</g:availability>");
    expect(body).toContain("<g:availability_date>2027-01-07T00:00:00Z</g:availability_date>");
  },
);
