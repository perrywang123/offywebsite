import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CartProvider, useCart } from "./CartProvider";
import { TOTE_GIFT_CODE } from "@/lib/tote-gift";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

const STORAGE_KEY = "offy.cart.v1";

/** 一个把购物车状态暴露到 DOM 上、方便断言的探针组件。 */
function Probe() {
  const { lines, catalogLoaded, count, catalog, add, setQty } = useCart();
  return (
    <div>
      <span data-testid="lines">{JSON.stringify(lines)}</span>
      <span data-testid="loaded">{String(catalogLoaded)}</span>
      <span data-testid="count">{String(count)}</span>
      <span data-testid="tote-style">{catalog[TOTE_GIFT_CODE]?.styleName}</span>
      <span data-testid="purchase-status">
        {JSON.stringify(catalog.offy_redrush?.purchaseStatus)}
      </span>
      <button onClick={() => add("offy_redrush")}>Add test item</button>
      <button onClick={() => setQty("offy_redrush", 3)}>Increase test quantity</button>
    </div>
  );
}

const PRODUCT = {
  code: "offy_redrush",
  slug: "offy_redrush",
  name: { en: "NEON RUSH", zh: "赤红冲锋" },
  description: { en: "", zh: "" },
  price: { currency: "usd", amountCents: 4990 },
  series: "outdoor-sporty",
  dimensions: null,
  emotionTags: { en: [], zh: [] },
  images: ["https://cdn.example/a.jpg"],
  available: true,
};

/** 目录接口只返回三个 collection 的成员;offy-sticker-sheet 不在其中。 */
function mockRoutes({ catalog }: { catalog: "ok" | "500" | "reject" }) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/products") {
      if (catalog === "reject") throw new Error("network down");
      if (catalog === "500") return { ok: false, status: 500, json: async () => ({}) } as Response;
      return {
        ok: true,
        status: 200,
        json: async () => ({ products: [PRODUCT], categories: [] }),
      } as Response;
    }
    // 单品直查:只有不属于任何 collection 的商品会走到这里
    if (url.includes("offy-sticker-sheet")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          product: {
            ...PRODUCT,
            code: "offy-sticker-sheet",
            name: { en: "OFFY STICKER SHEET", zh: "贴纸" },
          },
        }),
      } as Response;
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const lines = () => JSON.parse(screen.getByTestId("lines").textContent ?? "[]");

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([{ code: "offy_redrush", quantity: 2 }]));
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("CartProvider 健壮性", () => {
  it.each(["catalog", "detail"] as const)(
    "keeps restocking status in current bag facts from %s",
    async (source) => {
      const restockingProduct = {
        ...PRODUCT,
        purchaseStatus: { kind: "restocking", expectedShipDate: "2026-12-30" },
      };
      const get = vi.fn(async (input: RequestInfo | URL) =>
        Response.json(
          String(input) === "/api/products"
            ? { products: source === "catalog" ? [restockingProduct] : [] }
            : { product: restockingProduct },
        ),
      );
      vi.stubGlobal("fetch", get);
      render(
        <CartProvider>
          <Probe />
        </CartProvider>,
      );
      await waitFor(() =>
        expect(screen.getByTestId("purchase-status")).toHaveTextContent("2026-12-30"),
      );
      expect(lines()).toEqual([{ code: "offy_redrush", quantity: 2 }]);
      expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]")).toEqual(lines());
    },
  );

  it("keeps a saved on-hold product and refuses increases in the bag store", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          products: [{ ...PRODUCT, available: false, purchaseStatus: { kind: "on-hold" } }],
        }),
      ),
    );
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("purchase-status")).toHaveTextContent("on-hold"));
    fireEvent.click(screen.getByRole("button", { name: "Add test item" }));
    fireEvent.click(screen.getByRole("button", { name: "Increase test quantity" }));
    expect(lines()).toEqual([{ code: "offy_redrush", quantity: 2 }]);
  });

  it("restores the explicitly selected tote style through the variant-aware market lookup", async () => {
    const variantId = "gid://shopify/ProductVariant/22";
    const gift = { code: TOTE_GIFT_CODE, quantity: 1, variantId };
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ code: PRODUCT.code, quantity: 3 }, gift]),
    );
    const get = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/cart/tote-gift")
        return Response.json({
          minimum: 3,
          qualifyingQuantity: 3,
          availableVariantIds: [variantId],
        });
      const pack = { ...PRODUCT, code: TOTE_GIFT_CODE };
      return Response.json(
        url === "/api/products"
          ? { products: [PRODUCT, pack] }
          : {
              product: { ...pack, variantId, styleName: "Sleeping" },
            },
      );
    });
    vi.stubGlobal("fetch", get);
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("tote-style")).toHaveTextContent("Sleeping"));
    expect(lines()).toEqual([{ code: PRODUCT.code, quantity: 3 }, gift]);
    expect(get).toHaveBeenCalledWith(
      `/api/products/${TOTE_GIFT_CODE}?variant=${encodeURIComponent(variantId)}`,
      expect.anything(),
    );
  });

  it("S1:目录接口返回 500 时不得清空购物袋(也不得把空数组写回 window.localStorage)", async () => {
    mockRoutes({ catalog: "500" });
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loaded").textContent).toBe("true"));
    expect(lines()).toEqual([{ code: "offy_redrush", quantity: 2 }]);
    // 关键:持久化的内容也必须保住 —— 旧实现会在这里写回 []
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]")).toEqual([
      { code: "offy_redrush", quantity: 2 },
    ]);
  });

  it("S3:目录接口网络失败时 catalogLoaded 仍要置位,否则购物袋页永远转圈", async () => {
    mockRoutes({ catalog: "reject" });
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loaded").textContent).toBe("true"));
    expect(lines()).toEqual([{ code: "offy_redrush", quantity: 2 }]);
  });

  it("S2:目录里没有、但单品接口能查到的商品必须留在购物袋里", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ code: "offy-sticker-sheet", quantity: 1 }]),
    );
    mockRoutes({ catalog: "ok" });
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loaded").textContent).toBe("true"));
    await waitFor(() => expect(lines()).toEqual([{ code: "offy-sticker-sheet", quantity: 1 }]));
    expect(screen.getByTestId("count").textContent).toBe("1");
  });

  it("a market-specific 404 preserves identity and quantity for shopper review", async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([{ code: "long-gone", quantity: 1 }]));
    mockRoutes({ catalog: "ok" });
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loaded").textContent).toBe("true"));
    await waitFor(() => expect(lines()).toEqual([{ code: "long-gone", quantity: 1 }]));
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]")).toEqual([
      { code: "long-gone", quantity: 1 },
    ]);
  });
});
