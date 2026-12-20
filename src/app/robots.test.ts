// @vitest-environment node
import { expect, it } from "vitest";
import robots from "./robots";

it("disallows checkout, cart, api, and internal marketing redirect routes while advertising sitemap", () => {
  const result = robots();
  const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
  expect(rule.allow).toEqual([
    "/",
    "/api/feeds/google-merchant.xml$",
    "/api/feeds/google-merchant.xml?",
  ]);
  expect(rule.disallow).toEqual(
    expect.arrayContaining(["/api/", "/checkout", "/cart", "/r/", "/discount/", "/__shopify/"]),
  );
  expect(result.sitemap).toMatch(/\/sitemap\.xml$/);
});
