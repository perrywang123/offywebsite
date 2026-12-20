// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import type { Product } from "@/lib/catalog/types";
import { MARKET_COOKIE, serializeMarketCookie } from "@/lib/market";
import { getLiveProductByCode } from "@/server/catalog/live";
import { POST } from "./route";

vi.mock("@/server/checkout-diagnostics/runtime", () => ({
  startCheckoutRecording: () => undefined,
}));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  isShopifyConfigured: () => true,
  shopifyOrigin: () => "https://fixture.myshopify.com",
}));
vi.mock("@/server/catalog/live", () => ({ getLiveProductByCode: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const merchandiseId = "gid://shopify/ProductVariant/123";
const checkoutUrl = "https://fixture.myshopify.com/checkouts/test";

async function checkout(
  country: string,
  currency: string,
  intent: "cart" | "buy-now",
  returnedCountry = country,
  returnedCurrency = currency,
) {
  const quantity = intent === "cart" ? 2 : 1;
  const code = "mint-breeze";
  vi.mocked(getLiveProductByCode).mockResolvedValue({
    code,
    priceCents: country === "GB" ? 3390 : 5590,
    currency,
    isAvailable: true,
    isUpcoming: false,
    isQuoteOnly: false,
    shopifyVariantId: merchandiseId,
  } as Product);
  const transport = vi.fn<typeof fetch>(async () =>
    Response.json({
      data: {
        cartCreate: {
          cart: {
            id: "fixture",
            checkoutUrl,
            buyerIdentity: { countryCode: returnedCountry },
            cost: {
              totalAmount: {
                currencyCode: returnedCurrency,
                amount: String((country === "GB" ? 33.9 : 55.9) * quantity),
              },
            },
          },
          userErrors: [],
        },
      },
    }),
  );
  vi.stubGlobal("fetch", transport);
  const res = await POST(
    new Request("http://localhost/api/payments/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-country-code": "US",
        cookie: MARKET_COOKIE + "=" + serializeMarketCookie({ source: "manual", country }),
      },
      body: JSON.stringify({
        provider: "shopify",
        intent,
        expectedCountry: country,
        items: [{ code, quantity }],
        locale: "en",
      }),
    }),
  );
  expect(getLiveProductByCode).toHaveBeenCalledWith(code, country);
  expect(transport).toHaveBeenCalledTimes(1);
  const { query, variables } = JSON.parse(String(transport.mock.calls[0][1]?.body));
  expect(query).toContain("@inContext(country: " + country + ",");
  expect(query).toContain("buyerIdentity: { countryCode: " + country + " }");
  expect(variables.lines).toEqual([{ merchandiseId, quantity }]);
  const returnUrl = new URL(
    variables.attributes.find((a: { key: string }) => a.key === "return_url").value,
  );
  expect(returnUrl.searchParams.get("source")).toBe(intent === "buy-now" ? "buy-now" : null);
  return res;
}

it.each([
  ["GB", "GBP"],
  ["SG", "SGD"],
])(
  "honors the confirmed %s destination for both intents despite a different GeoIP region",
  async (country, currency) => {
    for (const intent of ["cart", "buy-now"] as const) {
      const res = await checkout(country, currency, intent);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ redirect: { url: checkoutUrl } });
    }
  },
);

it.each([
  ["US", "GBP"],
  ["GB", "USD"],
])("does not redirect on a conflicting cart response (%s, %s)", async (country, currency) => {
  const res = await checkout("GB", "GBP", "buy-now", country, currency);
  expect(res.status).toBe(502);
  expect(await res.json()).not.toHaveProperty("redirect");
});
