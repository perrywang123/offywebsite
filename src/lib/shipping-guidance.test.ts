import { describe, expect, it } from "vitest";
import { deliveryForDestination } from "./shipping-guidance";

describe("legacy shipping estimate", () => {
  it.each([
    ["US", "10–20"],
    ["CA", "10–20"],
    ["GB", "10–20"],
    ["HK", "3–7"],
    ["SG", "4–10"],
    ["TH", "4–10"],
    ["MY", "4–10"],
    ["NZ", "8–18"],
    ["AU", "8–18"],
  ])("uses dispatch-based transit for %s", (country, expected) => {
    expect(deliveryForDestination("10–15 calendar days", country)).toBe(
      expected + " business days after dispatch",
    );
  });
  it("does not invent a window or discard deliberate product-specific estimates", () => {
    expect(deliveryForDestination("10–15 calendar days", "ZZ")).toBeUndefined();
    expect(deliveryForDestination(undefined, "US")).toBeUndefined();
    expect(deliveryForDestination("7–10 business days", "US")).toBe("7–10 business days");
  });
});
