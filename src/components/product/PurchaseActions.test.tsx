import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { PurchaseActions } from "./PurchaseActions";

const state = vi.hoisted(() => ({
  pending: false,
  failed: false,
  blocked: null as null | { code: string }[],
  destinationChanged: false,
  startCheckout: vi.fn(),
  add: vi.fn(),
  savedQuantity: 0,
  save: vi.fn(),
  country: "CA",
}));
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/components/cart/CartProvider", () => ({
  useCart: () => ({
    add: state.add,
    catalog: {},
    lines: state.savedQuantity ? [{ code: "current", quantity: state.savedQuantity }] : [],
  }),
}));
vi.mock("@/components/cart/useCheckoutRedirect", () => ({ useCheckoutRedirect: () => state }));
beforeEach(() => {
  Object.assign(state, {
    pending: false,
    failed: false,
    blocked: null,
    destinationChanged: false,
    savedQuantity: 0,
  });
  state.save.mockReset();
  state.country = "CA";
  state.startCheckout.mockReset();
  state.add.mockReset().mockReturnValue(true);
});
const props = { code: "current", isAvailable: true, isUpcoming: false };
it("buys just the current unit, without adding to or opening the bag", () => {
  render(<PurchaseActions {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "buyNow" }));
  expect(state.startCheckout).toHaveBeenCalledWith([{ code: "current", quantity: 1 }]);
  expect(state.add).not.toHaveBeenCalled();
});
it("keeps Add to Bag as its existing one-unit action", () => {
  render(<PurchaseActions {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "addToBag" }));
  expect(state.add).toHaveBeenCalledWith("current", 1);
  expect(state.startCheckout).not.toHaveBeenCalled();
});
it("keeps both purchase actions available with a restocking notice", () => {
  render(<PurchaseActions {...props} purchaseStatus={{ kind: "restocking" }} />);
  expect(screen.getByText("restocking.label")).toBeVisible();
  expect(screen.getByText("restocking.shippingHint")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "addToBag" }));
  fireEvent.click(screen.getByRole("button", { name: "buyNow" }));
  expect(state.add).toHaveBeenCalledWith("current", 1);
  expect(state.startCheckout).toHaveBeenCalledWith([{ code: "current", quantity: 1 }]);
});
it("replaces both purchase actions with a notice for an on-hold product", () => {
  render(<PurchaseActions {...props} purchaseStatus={{ kind: "on-hold" }} />);
  expect(screen.getByText("onHold.label")).toBeVisible();
  expect(screen.queryByRole("button", { name: "addToBag" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "buyNow" })).not.toBeInTheDocument();
});
it("prevents a second limited unit in the bag while Buy Now still submits only one unit", () => {
  state.savedQuantity = 1;
  render(<PurchaseActions {...props} maxQuantityPerOrder={1} />);
  const add = screen.getByRole("button", { name: "inBag" });
  expect(add).toBeDisabled();
  fireEvent.click(add);
  expect(state.add).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "buyNow" }));
  expect(state.startCheckout).toHaveBeenCalledWith([{ code: "current", quantity: 1 }]);
});
it("disables both buttons while redirect preparation is pending", () => {
  state.pending = true;
  render(<PurchaseActions {...props} />);
  expect(screen.getByRole("button", { name: "addToBag" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "openingCheckout" })).toBeDisabled();
});
it("offers a retry and keeps Add to Bag available on transient failure", async () => {
  state.failed = true;
  render(<PurchaseActions {...props} />);
  expect(screen.getByRole("alert")).toHaveTextContent("buyNowFailed");
  expect(screen.getByRole("button", { name: "addToBag" })).toBeEnabled();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "tryAgain" })));
  expect(state.startCheckout).toHaveBeenCalledTimes(1);
});
it.each(["blocked", "destinationChanged"])("gives a refresh action on %s", (key) => {
  if (key === "blocked") state.blocked = [{ code: "current" }];
  else state.destinationChanged = true;
  render(<PurchaseActions {...props} />);
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "refreshProduct" })).toBeEnabled();
});
it("disables both actions when sold out and omits actions for upcoming", () => {
  const { rerender } = render(
    <PurchaseActions {...props} purchaseStatus={{ kind: "restocking" }} isAvailable={false} />,
  );
  expect(screen.getAllByRole("button")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "outOfStock" })).toBeDisabled();
  expect(screen.getAllByRole("button").every((b) => b.hasAttribute("disabled"))).toBe(true);
  expect(screen.queryByText("restocking.label")).not.toBeInTheDocument();
  rerender(<PurchaseActions {...props} purchaseStatus={{ kind: "restocking" }} isUpcoming />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByText("restocking.label")).not.toBeInTheDocument();
});

vi.mock("@/components/market/MarketProvider", () => ({
  useOptionalMarket: () => ({ state: { country: state.country }, ready: true, save: state.save }),
}));
it("asks before changing the destination and repricing an existing bag on a different country offer", () => {
  state.savedQuantity = 1;
  render(<PurchaseActions {...props} offerCountry="US" />);
  expect(screen.queryByRole("button", { name: "buyNow" })).toBeNull();
  expect(screen.queryByRole("button", { name: "addToBag" })).toBeNull();
  expect(state.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "offer.switch" }));
  expect(state.save).toHaveBeenCalledWith("US", true);
  expect(state.startCheckout).not.toHaveBeenCalled();
  expect(state.add).not.toHaveBeenCalled();
});
it("keeps normal checkout on matching market offers", () => {
  render(<PurchaseActions {...props} offerCountry="CA" />);
  fireEvent.click(screen.getByRole("button", { name: "buyNow" }));
  expect(state.startCheckout).toHaveBeenCalledWith([{ code: "current", quantity: 1 }]);
});

it.each(["GB", "SG"] as const)(
  "enables add and immediate purchase after confirmation of a %s offer",
  (country) => {
    const { rerender } = render(<PurchaseActions {...props} offerCountry={country} />);
    expect(state.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "buyNow" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "offer.switch" }));
    expect(state.save).toHaveBeenCalledWith(country, false);
    state.country = country;
    rerender(<PurchaseActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "addToBag" }));
    expect(state.add).toHaveBeenCalledWith("current", 1);
    fireEvent.click(screen.getByRole("button", { name: "buyNow" }));
    expect(state.startCheckout).toHaveBeenCalledWith([{ code: "current", quantity: 1 }]);
    expect(screen.queryByRole("alert")).toBeNull();
  },
);
