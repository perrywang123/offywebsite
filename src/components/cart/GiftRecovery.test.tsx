import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TOTE_GIFT_CODE as tote } from "@/lib/tote-gift";
import { SWAN_QUEEN_GIFT_CODE as swan } from "@/lib/order-gifts";
import { type CartLine } from "@/lib/cart";
import { CartProvider, useCart } from "./CartProvider";
import { CartDrawer } from "./CartDrawer";
import CartPage from "@/app/[locale]/cart/page";

vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: React.ComponentProps<"a">) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/market/CountrySelector", () => ({ CountryTrigger: () => null }));
vi.mock("./checkout-diagnostics-client", () => ({
  beginCheckoutAttempt: vi.fn(),
  reportCheckoutObservation: vi.fn(),
}));
vi.mock("@/components/marketing/runtime", () => ({
  registerMetaProducts: vi.fn(),
  observeMeta: vi.fn(),
  metaCartData: vi.fn(),
  checkoutMarketingContext: vi.fn(),
}));
const key = "offy.cart.v1",
  id = "gid://shopify/ProductVariant/123";
const paid = { code: "mint-breeze", quantity: 6 },
  bag = { code: tote, quantity: 1, variantId: id },
  queen = { code: swan, quantity: 1 };
const saved = () => JSON.parse(localStorage.getItem(key) ?? "[]");
function Controls() {
  const c = useCart();
  return (
    <>
      <button onClick={c.open}>show</button>
      <button onClick={() => c.setQty(paid.code, 3)}>reduce</button>
      <output data-testid="count">{c.count}</output>
    </>
  );
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});
function setup(view: string, lines: CartLine[], failure = "") {
  localStorage.setItem(key, JSON.stringify(lines));
  const sent: CartLine[][] = [];
  let error = failure;
  const item = (code: string) => ({
    code,
    name: { en: code, zh: code },
    images: [],
    available: true,
    price: { currency: "usd", amountCents: code === paid.code ? 4990 : 0 },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url === "/api/products")
        return Response.json({
          products: [
            {
              ...item(paid.code),
              available: error !== "soldPaid",
              maxQuantityPerOrder: error === "limit" ? 1 : undefined,
            },
            item(swan),
          ],
        });
      if (url.startsWith("/api/products/" + tote)) {
        if (error === "lookup") return new Response(null, { status: 503 });
        if (error === "removed") return new Response(null, { status: 404 });
        return Response.json({
          product: {
            ...item(tote),
            available: error !== "sold",
            variantId: id,
            styleName: "Sleeping",
          },
        });
      }
      const body = JSON.parse(String(options?.body));
      if (url.startsWith("/api/cart/")) {
        const isTote = url.endsWith("tote-gift");
        if ((error === "timeout" && isTote) || (error === "swanTimeout" && !isTote))
          return new Response(null, { status: 503 });
        return Response.json({
          minimum: isTote ? 3 : 6,
          qualifyingQuantity: body[0]?.quantity ?? 0,
          availableVariantIds: [isTote ? id : id + "4"],
        });
      }
      if (url === "/api/payments/checkout") {
        sent.push(body.items);
        if (error === "late")
          return Response.json(
            { items: [{ code: swan, reason: "gift_not_free" }] },
            { status: 400 },
          );
        return Response.json({ error: "test_stop" }, { status: 502 });
      }
      throw Error(url);
    }),
  );
  render(
    <CartProvider>
      <Controls />
      {view === "drawer" ? <CartDrawer /> : <CartPage />}
    </CartProvider>,
  );
  if (view === "drawer") fireEvent.click(screen.getByText("show"));
  return {
    sent,
    recover: () => {
      error = "";
    },
  };
}
const button = () => screen.getByRole("button", { name: /^checkout/i });
for (const view of ["drawer", "cart"]) {
  it.each(["legacy", "removed", "sold", "badId", "conflict"])(
    view + " releases paid checkout on %s tote without dropping SWAN QUEEN",
    async (mode) => {
      const gift =
        mode === "legacy"
          ? { ...bag, variantId: undefined }
          : mode === "badId"
            ? { ...bag, variantId: "123" }
            : bag;
      const { sent } = setup(
        view,
        [paid, gift, queen, ...(mode === "conflict" ? [{ ...bag, variantId: id + "5" }] : [])],
        mode,
      );
      await waitFor(() => expect(saved()).toEqual([paid, queen]));
      expect(screen.getByTestId("count")).toHaveTextContent("7");
      expect(screen.getByRole("link", { name: /choose.*style/i })).toBeVisible();
      await waitFor(() => expect(button()).toBeEnabled());
      fireEvent.click(button());
      await waitFor(() => expect(sent).toEqual([[paid, queen]]));
    },
  );
  it(view + " removes only SWAN QUEEN when quantity drops from 6 to 3", async () => {
    const { sent } = setup(view, [paid, bag, queen]);
    await waitFor(() => expect(button()).toBeEnabled());
    fireEvent.click(screen.getByText("reduce"));
    const reduced = { ...paid, quantity: 3 };
    await waitFor(() => expect(saved()).toEqual([reduced, bag]));
    expect(screen.getByText(/3 more eligible/)).toBeVisible();
    fireEvent.click(button());
    await waitFor(() => expect(sent).toEqual([[reduced, bag]]));
  });
  it.each(["lookup", "timeout"])(
    view + " preserves temporary %s failure and permits explicit exclusion",
    async (mode) => {
      const { sent } = setup(view, [paid, bag, queen], mode);
      await screen.findByText("Recheck gift");
      await waitFor(() => expect(button()).toBeEnabled());
      expect(button()).toHaveTextContent(/without.*tote/i);
      expect(saved()).toEqual([paid, bag, queen]);
      fireEvent.click(button());
      await waitFor(() => expect(sent).toEqual([[paid, queen]]));
    },
  );
  it(view + " retries pending gift with the same variant", async () => {
    const { sent, recover } = setup(view, [paid, bag], "timeout");
    const retry = await screen.findByText("Recheck gift");
    recover();
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("button", { name: "checkout" })).toBeEnabled());
    fireEvent.click(button());
    await waitFor(() => expect(sent).toEqual([[paid, bag]]));
  });
  it(view + " permits another explicit attempt after a gift rejection", async () => {
    const { sent } = setup(view, [paid, bag, queen], "late");
    await waitFor(() => expect(button()).toBeEnabled());
    fireEvent.click(button());
    const proceed = await screen.findByRole("button", { name: /without SWAN QUEEN/i });
    await waitFor(() => expect(proceed).toBeEnabled());
    expect(sent).toEqual([[paid, bag, queen]]);
    fireEvent.click(proceed);
    await waitFor(() => expect(sent[1]).toEqual([paid, bag]));
  });
  it(view + " lets a tote through when SWAN QUEEN rules time out", async () => {
    const { sent } = setup(view, [paid, bag, queen], "swanTimeout");
    await screen.findByText("Recheck gift");
    await waitFor(() => expect(button()).toBeEnabled());
    expect(button()).toHaveTextContent(/without SWAN QUEEN/);
    fireEvent.click(button());
    await waitFor(() => expect(sent).toEqual([[paid, bag]]));
  });
  it(view + " drops both gifts below their respective thresholds", async () => {
    const one = { ...paid, quantity: 1 };
    const { sent } = setup(view, [one, bag, queen]);
    await waitFor(() => expect(saved()).toEqual([one]));
    expect(screen.getByText(/2 more eligible/)).toBeVisible();
    expect(screen.getByText(/5 more eligible/)).toBeVisible();
    fireEvent.click(button());
    await waitFor(() => expect(sent).toEqual([[one]]));
  });
  it.each(["limit", "soldPaid"])(view + " never bypasses %s", async (mode) => {
    setup(view, [paid, { code: tote, quantity: 1 }], mode);
    await waitFor(() => expect(saved()).toEqual([paid]));
    expect(button()).toBeDisabled();
  });
  it(view + " clears orphan gifts without offering a gift-only checkout", async () => {
    setup(view, [bag, queen]);
    await waitFor(() => expect(saved()).toEqual([]));
    expect(screen.queryByRole("button", { name: /checkout/i })).toBeNull();
  });
}
