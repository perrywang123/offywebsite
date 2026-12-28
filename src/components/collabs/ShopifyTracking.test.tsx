import { StrictMode } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ShopifyPageTracking } from "./ShopifyTracking";

const location = vi.hoisted(() => ({ path: "/collections/a", search: "ad_id=12" }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.path,
  useSearchParams: () => new URLSearchParams(location.search),
}));
const collection = { id: "gid://shopify/Collection/77", handle: "frontpage" };
const view = () => (
  <StrictMode>
    <ShopifyPageTracking />
    <ShopifyPageTracking resource={{ path: "/collections/a", collection }} />
  </StrictMode>
);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  location.path = "/collections/a";
  location.search = "ad_id=12";
});
it("publishes each page and its resource once when the SDK arrives, without reusing a stale route", () => {
  vi.useFakeTimers();
  const publish = vi.fn();
  const page = render(view());
  vi.stubGlobal("Shopify", { analytics: { publish } });
  act(() => vi.advanceTimersByTime(550));
  page.rerender(view());
  expect(publish.mock.calls).toEqual([["page_viewed"], ["collection_viewed", { collection }]]);
  location.search = "ad_id=13";
  page.rerender(view());
  expect(publish).toHaveBeenCalledTimes(4);
  location.path = "/products/other";
  page.rerender(view());
  expect(publish).toHaveBeenCalledTimes(5);
  expect(publish).toHaveBeenLastCalledWith("page_viewed");
});
it("waits for permission and does not replay when consent is collected twice", () => {
  let allowed = false;
  const publish = vi.fn();
  vi.stubGlobal("Shopify", {
    analytics: { publish },
    customerPrivacy: { analyticsProcessingAllowed: () => allowed },
  });
  render(view());
  expect(publish).not.toHaveBeenCalled();
  allowed = true;
  act(() => {
    document.dispatchEvent(new Event("visitorConsentCollected"));
    document.dispatchEvent(new Event("visitorConsentCollected"));
  });
  expect(publish.mock.calls).toEqual([["page_viewed"], ["collection_viewed", { collection }]]);
});
it("does not publish to a denied analytics session or let an SDK error escape to shopping", () => {
  const publish = vi.fn(() => {
    throw Error("unavailable");
  });
  vi.stubGlobal("Shopify", {
    analytics: { publish },
    customerPrivacy: { analyticsProcessingAllowed: () => false },
  });
  const page = render(view());
  expect(publish).not.toHaveBeenCalled();
  vi.stubGlobal("Shopify", { analytics: { publish } });
  location.search = "ad_id=13";
  expect(() => page.rerender(view())).not.toThrow();
  expect(publish).toHaveBeenCalledTimes(2);
});
