// @vitest-environment node
import { existsSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { env } from "@/lib/env";
import { trackingProxy, trackingContext } from "./storefront";
import { cartCreate } from "../payments/shopify/client";

const original = { ...env };
const origin = "https://isoffy.com";
const request = (path: string, source = origin) =>
  new Request("http://localhost:3000" + path, {
    method: "POST",
    headers: {
      origin: source,
      "content-type": "application/json",
      cookie:
        "_shopify_essential=x; _shopify_y=old; cartSecret=private; offy_admin=private; _fbp=private",
      authorization: "private",
      "x-offy-admin-ingress": "private",
      "shopify-storefront-private-token": "private",
      "x-forwarded-host": "untrusted.test",
      "shopify-storefront-consent-management": "1",
      "sec-gpc": "1",
    },
    body: '{"consent":false}',
  });
const upstream = vi.fn<typeof fetch>();
beforeEach(() => {
  Object.assign(env, {
    SITE_URL: origin,
    SHOPIFY_STORE_DOMAIN: "offy-integration.myshopify.com",
    SHOPIFY_STOREFRONT_TOKEN: "test",
    META_TRACKING_ENABLED: "true",
    META_PIXEL_ID: "123456",
  });
  vi.stubGlobal("fetch", upstream);
  upstream.mockImplementation(
    async () =>
      new Response("{}", {
        headers: { "set-cookie": "_shopify_essential=rotated; Path=/; Secure; HttpOnly" },
      }),
  );
});
afterEach(() => {
  Object.assign(env, original);
  vi.unstubAllGlobals();
  upstream.mockReset();
});

it("escapes the private directory prefix of the Shopify SDK route", () => {
  expect(existsSync("src/app/%5F_shopify/[[...path]]/route.ts")).toBe(true);
});

it.each(["/api/collect?source=shop", "/services/privacy_consent", "/collect"])(
  "passes SDK %s and only public session context through actual Hydrogen",
  async (path) => {
    const response = await trackingProxy(request("/__shopify" + path));
    expect(response.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, init] = upstream.mock.calls[0];
    expect(String(url)).toBe("https://offy-integration.myshopify.com" + path);
    expect(init?.method).toBe("POST");
    expect(await new Response(init?.body).text()).toBe('{"consent":false}');
    const headers = new Headers(init?.headers);
    expect(headers.get("cookie")).toBe("_shopify_essential=x; _shopify_y=old");
    expect([...headers.values()].join(" ")).not.toMatch(/private|untrusted/);
    expect(headers.get("sec-gpc")).toBe("1");
    expect(headers.get("sec-shopify-storefront-origin")).toBe(origin);
    expect(response.headers.get("set-cookie")).toContain("_shopify_essential=rotated");
    expect(response.headers.get("cache-control")).toContain("no-store");
  },
);

it("refuses arbitrary suffixes and foreign browser submissions before transport", async () => {
  for (const path of [
    "/__shopify/admin",
    "/__shopify/api/collect/other",
    "/__shopify/services/privacy_consent/sub",
    "/__shopify/api/2026-07/graphql.json/path",
  ]) {
    expect((await trackingProxy(request(path))).status).toBe(404);
  }
  expect(
    (await trackingProxy(request("/__shopify/api/collect", "https://other.test"))).status,
  ).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
});

it("preserves the consent SDK's versioned Storefront proxy and rotated session", async () => {
  const response = await trackingProxy(request("/api/unstable/graphql.json?operationName=consent"));
  expect(response.status).toBe(200);
  const [url, init] = upstream.mock.calls[0];
  expect(String(url)).toContain("offy-integration.myshopify.com/api/unstable/graphql.json");
  expect(new Headers(init?.headers).get("cookie")).toBe("_shopify_essential=x; _shopify_y=old");
  expect(response.headers.get("set-cookie")).toContain("_shopify_essential=rotated");
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("passes Shopify session to cartCreate, without adding tracking labels to a signed checkout URL or leaking other cookies", async () => {
  const checkoutUrl = "https://offy-integration.myshopify.com/checkouts/abc?key=unchanged";
  upstream.mockResolvedValueOnce(
    Response.json(
      { data: { cartCreate: { cart: { id: "cart", checkoutUrl }, userErrors: [] } } },
      { headers: { "set-cookie": "_shopify_essential=checkout; Path=/; Secure; HttpOnly" } },
    ),
  );
  const ctx = trackingContext(request("/api/payments/checkout"), "GB", "en");
  const lines = [{ merchandiseId: "gid://shopify/ProductVariant/1", quantity: 2 }];
  const cart = await cartCreate(lines, upstream, "en", "GB", undefined, undefined, undefined, {
    context: ctx,
    checkoutReference: "ref-test",
  });
  expect(cart.checkoutUrl).toBe(checkoutUrl);
  const reply = new Headers();
  ctx.applyResponseHeaders(reply);
  expect(reply.get("set-cookie")).toContain("_shopify_essential=checkout");
  const init = upstream.mock.calls[0][1]!;
  const headers = new Headers(init.headers);
  expect(headers.get("cookie")).toBe("_shopify_essential=x; _shopify_y=old");
  expect(headers.get("sec-gpc")).toBe("1");
  const body = JSON.parse(String(init.body));
  expect(body.query).toContain("@inContext(country: GB");
  expect(body.query).toContain("buyerIdentity: { countryCode: GB }");
  expect(body.variables).toMatchObject({
    lines,
    attributes: [{ key: "offy_checkout_ref", value: "ref-test" }],
  });
});
