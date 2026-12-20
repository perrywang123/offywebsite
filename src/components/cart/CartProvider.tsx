"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { z } from "zod";
import {
  addLine,
  cartCount,
  removeLine,
  setQuantity,
  selectToteGift,
  type CartState,
} from "@/lib/cart";
import { SHOPIFY_VARIANT_ID, TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { isOrderGiftCode, orderGiftNames, SWAN_QUEEN_GIFT_CODE } from "@/lib/order-gifts";
import { registerMetaProducts, observeMeta, metaCartData } from "@/components/marketing/runtime";
import { useOptionalMarket } from "@/components/market/MarketProvider";
import { MARKET_REVIEW_BAG } from "@/lib/market";
import {
  productPurchaseStatusSchema,
  type ProductPurchaseStatus,
} from "@/lib/catalog/purchase-status";
import { useBagGifts, type GiftNotice } from "./useBagGifts";
const STORAGE_KEY = "offy.cart.v1";
export interface CartCatalogEntry {
  code: string;
  name: { en: string; zh: string };
  images: string[];
  priceCents: number;
  currency: string;
  available: boolean;
  purchaseStatus?: ProductPurchaseStatus;
  maxQuantityPerOrder?: 1;
  styleName?: string;
}
export type CatalogStatus = "loading" | "ready" | "unavailable";
interface CartContextValue {
  lines: CartState;
  catalog: Record<string, CartCatalogEntry>;
  catalogStatus: CatalogStatus;
  giftNotices: GiftNotice[];
  checkingGifts: boolean;
  catalogLoaded: boolean;
  count: number;
  isOpen: boolean;
  mounted: boolean;
  add: (code: string, qty?: number, maxQuantityPerOrder?: 1) => boolean;
  addToteGift: (variantId: string) => void;
  addSwanGift: () => void;
  remove: (code: string) => void;
  setQty: (code: string, qty: number) => void;
  open: () => void;
  close: () => void;
  clear: () => void;
  refresh: () => Promise<boolean>;
}
const itemSchema = z.object({
  code: z.string().min(1),
  name: z.object({ en: z.string().min(1), zh: z.string() }),
  images: z.array(z.string()),
  price: z.object({
    currency: z.string().regex(/^[a-zA-Z]{3}$/),
    amountCents: z.number().int().nonnegative().safe(),
  }),
  available: z.boolean(),
  purchaseStatus: productPurchaseStatusSchema.optional(),
  maxQuantityPerOrder: z.literal(1).optional(),
  variantId: z.string().regex(SHOPIFY_VARIANT_ID).optional(),
  styleName: z.string().min(1).optional(),
});
function entry(value: unknown): CartCatalogEntry {
  const p = itemSchema.parse(value);
  return {
    code: p.code,
    name:
      p.code === SWAN_QUEEN_GIFT_CODE
        ? { en: orderGiftNames[p.code], zh: orderGiftNames[p.code] }
        : p.name,
    images: p.images,
    priceCents: p.price.amountCents,
    currency: p.price.currency.toUpperCase(),
    available: p.available && p.purchaseStatus?.kind !== "on-hold",
    ...(p.purchaseStatus ? { purchaseStatus: p.purchaseStatus } : {}),
    maxQuantityPerOrder: isOrderGiftCode(p.code) ? 1 : p.maxQuantityPerOrder,
    ...(p.styleName ? { styleName: p.styleName } : {}),
  };
}
function savedLines(): CartState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.reduce<CartState>((all, line) => {
      const p = z
        .object({
          code: z.string().min(1).max(200),
          quantity: z.number().finite(),
          variantId: z.unknown().optional(),
        })
        .safeParse(line);
      if (!p.success || p.data.quantity <= 0) return all;
      const { code, quantity, variantId } = p.data;
      const next = addLine(all, code, quantity);
      if (code !== TOTE_GIFT_CODE) return next;
      // Keep a legacy line removable. Conflicting saved variants require explicit reselection.
      const existing = all.find((item) => item.code === code);
      const validStyle =
        typeof variantId === "string" &&
        SHOPIFY_VARIANT_ID.test(variantId) &&
        (!existing || existing.variantId === variantId);
      return next.map((item) =>
        item.code === code
          ? { code, quantity: item.quantity, ...(validStyle ? { variantId } : {}) }
          : item,
      );
    }, []);
  } catch {
    return [];
  }
}
const CartContext = createContext<CartContextValue | null>(null);
export function CartProvider({ children }: { children: React.ReactNode }) {
  const market = useOptionalMarket();
  const marketReady = market?.ready ?? true;
  const expectedCountry = market?.state.country;
  const reloadDestination = market?.reloadDestination;
  const [lines, setLines] = useState<CartState>([]),
    linesRef = useRef<CartState>([]);
  const [catalog, setCatalog] = useState<Record<string, CartCatalogEntry>>({});
  const [failedGifts, setFailedGifts] = useState<Set<string>>(new Set());
  const [removedGifts, setRemovedGifts] = useState<GiftNotice[]>([]);
  const [catalogStatus, setStatus] = useState<CatalogStatus>("loading");
  const [isOpen, setOpen] = useState(false),
    [mounted, setMounted] = useState(false);
  const hydrated = useRef(false),
    generation = useRef(0),
    alive = useRef(true),
    closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const updateLines = useCallback((next: CartState, removed: GiftNotice[] = []) => {
    setRemovedGifts((previous) =>
      removed.length
        ? [...previous.filter((item) => !removed.some((r) => r.code === item.code)), ...removed]
        : [],
    );
    const previous = linesRef.current;
    linesRef.current = next;
    setLines(next);
    if (hydrated.current) {
      try {
        // Automatic cleanup in a background tab must not overwrite a newer purchase.
        if (removed.length && JSON.stringify(savedLines()) !== JSON.stringify(previous)) return;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable; session bag still works */
      }
    }
  }, []);
  const exclude = useCallback(
    (source: CartState, issues: GiftNotice[]) => {
      if (source !== linesRef.current) return;
      updateLines(
        source.filter((line) => !issues.some((issue) => issue.code === line.code)),
        issues,
      );
    },
    [updateLines],
  );
  const reviewed = useBagGifts(
    lines,
    catalog,
    catalogStatus === "ready" && marketReady,
    failedGifts,
    exclude,
  );

  const refresh = useCallback(async (): Promise<boolean> => {
    const request = ++generation.current;
    setStatus((prev) => (prev === "unavailable" ? "unavailable" : "loading"));
    setCatalog({});
    const current = linesRef.current.map((l) => ({ ...l }));
    try {
      const res = await fetch("/api/products", {
        headers: expectedCountry ? { "X-Offy-Expected-Country": expectedCountry } : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 409) {
        reloadDestination?.(current.length > 0);
        throw new Error("destination_changed");
      }
      if (!res.ok) throw new Error("catalog_unavailable");
      const failed = new Set<string>();
      const body = z.object({ products: z.array(z.unknown()) }).parse(await res.json());
      const products = body.products.flatMap((raw) => {
        const parsed = itemSchema.safeParse(raw);
        if (parsed.success) return [parsed.data];
        const code = z.object({ code: z.string() }).safeParse(raw);
        if (!code.success || !isOrderGiftCode(code.data.code)) throw parsed.error;
        return [];
      });
      const map: Record<string, CartCatalogEntry> = Object.fromEntries(
        products.filter((p) => p.code !== TOTE_GIFT_CODE).map((p) => [p.code, entry(p)]),
      );
      const missing = new Set<string>();
      await Promise.all(
        current
          .filter((l) => !map[l.code])
          .map(async (line) => {
            const isToteGift = line.code === TOTE_GIFT_CODE;
            if (isToteGift && !line.variantId) {
              missing.add(line.code);
              return;
            }
            try {
              const variant = isToteGift ? `?variant=${encodeURIComponent(line.variantId!)}` : "";
              const detail = await fetch(
                `/api/products/${encodeURIComponent(line.code)}${variant}`,
                {
                  headers: expectedCountry
                    ? { "X-Offy-Expected-Country": expectedCountry }
                    : undefined,
                  cache: "no-store",
                  signal: AbortSignal.timeout(10000),
                },
              );
              if (detail.status === 409) {
                reloadDestination?.(current.length > 0);
                throw new Error("destination_changed");
              }
              if (detail.status === 404) {
                missing.add(line.code);
                return;
              }
              if (!detail.ok) throw new Error("catalog_unavailable");
              const product = itemSchema.parse((await detail.json()).product);
              if (
                product.code !== line.code ||
                (isToteGift && (product.variantId !== line.variantId || !product.styleName))
              )
                throw new Error("product_mismatch");
              map[line.code] = entry(product);
            } catch (error) {
              if (
                !isOrderGiftCode(line.code) ||
                (error instanceof Error && error.message === "destination_changed")
              )
                throw error;
              failed.add(line.code);
              missing.add(line.code);
            }
          }),
      );
      if (!alive.current || request !== generation.current) return false;
      // A 404 can be destination-specific. Preserve identities until the shopper
      // removes them, without keeping any previous market's product facts.
      if (linesRef.current.some((l) => !map[l.code] && !missing.has(l.code)))
        throw new Error("unverified_lines");
      try {
        registerMetaProducts(
          Object.values(map).map((p) => ({
            code: p.code,
            quantity: 1,
            priceCents: p.priceCents,
            currency: p.currency,
          })),
        );
      } catch {
        /* optional observation only */
      }
      setFailedGifts(failed);
      setCatalog(map);
      setStatus("ready");
      return true;
    } catch {
      if (alive.current && request === generation.current) {
        setCatalog({});
        setStatus("unavailable");
      }
      return false;
    }
  }, [expectedCountry, reloadDestination]);
  useEffect(() => {
    alive.current = true;
    hydrated.current = true;
    updateLines(savedLines());
    if (marketReady) void refresh();
    try {
      if (sessionStorage.getItem(MARKET_REVIEW_BAG) === "1") {
        sessionStorage.removeItem(MARKET_REVIEW_BAG);
        setMounted(true);
        setOpen(true);
      }
    } catch {
      /* A saved bag still works without sessionStorage. */
    }
    const onVisible = () => {
      if (marketReady && document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      // This is a request epoch, not a DOM ref; invalidate work on unmount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++generation.current;
      document.removeEventListener("visibilitychange", onVisible);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, [refresh, updateLines, marketReady]);
  const open = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setMounted(true);
    setOpen(true);
    if (marketReady) void refresh();
  }, [refresh, marketReady]);
  const close = useCallback(() => {
    setOpen(false);
    closeTimer.current = setTimeout(() => setMounted(false), 360);
  }, []);
  const value = useMemo<CartContextValue>(
    () => ({
      lines: reviewed.lines,
      giftNotices: [
        ...removedGifts,
        ...reviewed.issues.filter((issue) => issue.reason === "retry"),
      ],
      catalog,
      catalogStatus,
      catalogLoaded: catalogStatus !== "loading",
      checkingGifts: reviewed.checking,
      count: cartCount(reviewed.lines),
      isOpen,
      mounted,
      refresh,
      add: (code, qty = 1, maxQuantityPerOrder) => {
        if (isOrderGiftCode(code) || catalog[code]?.purchaseStatus?.kind === "on-hold")
          return false;
        const before = linesRef.current.find((i) => i.code === code)?.quantity ?? 0;
        const limit = catalog[code]?.maxQuantityPerOrder ?? maxQuantityPerOrder;
        if (limit !== undefined && before + qty > limit) return false;
        const next = addLine(linesRef.current, code, qty);
        updateLines(next);
        try {
          const delta = (next.find((i) => i.code === code)?.quantity ?? 0) - before;
          if (delta > 0) observeMeta("AddToCart", metaCartData([{ code, quantity: delta }]));
        } catch {
          /* marketing cannot block a successful cart update */
        }
        open();
        return true;
      },
      addToteGift: (variantId) => {
        if (
          !hydrated.current ||
          !SHOPIFY_VARIANT_ID.test(variantId) ||
          catalog[TOTE_GIFT_CODE]?.purchaseStatus?.kind === "on-hold"
        )
          return;
        updateLines(selectToteGift(linesRef.current, variantId));
        open();
      },
      addSwanGift: () => {
        if (!hydrated.current || catalog[SWAN_QUEEN_GIFT_CODE]?.purchaseStatus?.kind === "on-hold")
          return;
        const current = linesRef.current;
        updateLines(
          current.some(({ code }) => code === SWAN_QUEEN_GIFT_CODE)
            ? setQuantity(current, SWAN_QUEEN_GIFT_CODE, 1)
            : addLine(current, SWAN_QUEEN_GIFT_CODE),
        );
        open();
      },
      remove: (code) => updateLines(removeLine(linesRef.current, code)),
      setQty: (code, qty) => {
        const before = linesRef.current.find((i) => i.code === code)?.quantity ?? 0;
        if (qty > before && catalog[code]?.purchaseStatus?.kind === "on-hold") return;
        const limit = isOrderGiftCode(code) ? 1 : catalog[code]?.maxQuantityPerOrder;
        if (limit !== undefined && qty > limit && qty > before) return;
        const next = setQuantity(linesRef.current, code, qty);
        updateLines(next);
        try {
          const delta = (next.find((i) => i.code === code)?.quantity ?? 0) - before;
          if (delta > 0) observeMeta("AddToCart", metaCartData([{ code, quantity: delta }]));
        } catch {
          /* optional observation only */
        }
      },
      open,
      close,
      clear: () => {
        ++generation.current;
        updateLines([]);
        setCatalog({});
        setStatus("ready");
      },
    }),
    [
      reviewed,
      removedGifts,
      catalog,
      catalogStatus,
      isOpen,
      mounted,
      refresh,
      updateLines,
      open,
      close,
    ],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart(): CartContextValue {
  const c = useContext(CartContext);
  if (!c) throw new Error("useCart must be used within CartProvider");
  return c;
}
