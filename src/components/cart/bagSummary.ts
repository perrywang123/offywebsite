import type { CartState, CartLine } from "@/lib/cart";
import { isOrderGiftCode } from "@/lib/order-gifts";
import { cartTotal } from "@/lib/pricing";
import type { CartCatalogEntry } from "./CartProvider";

// Only reviewed lines can enter either checkout action. Missing paid items
// remain visible and block both the regular and the gift-free action.
export function bagSummary(
  lines: CartState,
  catalog: Record<string, CartCatalogEntry>,
  pending: boolean,
) {
  const items = lines
    .map((line) => ({ line, product: catalog[line.code] }))
    .filter((x): x is { line: CartLine; product: CartCatalogEntry } => Boolean(x.product));

  // 逐行按**该行自己的币种**格式化(价格来自 /api/products,已按访客市场返回);
  // 小计交给 cartTotal:它绝不会把不同币种的金额相加,而是置位 mixed 让我们提示。
  const subtotal = cartTotal(
    items.map((x) => ({
      priceCents: isOrderGiftCode(x.line.code) ? 0 : x.product.priceCents,
      currency: x.product.currency,
      quantity: x.line.quantity,
    })),
  );

  const missing = lines.filter((line) => !catalog[line.code]);
  const overPurchaseLimit = items.some(
    ({ line, product }) =>
      product.maxQuantityPerOrder !== undefined && line.quantity > product.maxQuantityPerOrder,
  );
  const hasOnHoldItems = items.some(({ product }) => product.purchaseStatus?.kind === "on-hold");
  const hasSoldOutItems = items.some(
    ({ product }) => !product.available && product.purchaseStatus?.kind !== "on-hold",
  );
  const disabled =
    pending ||
    missing.length > 0 ||
    overPurchaseLimit ||
    subtotal.mixed ||
    hasOnHoldItems ||
    hasSoldOutItems ||
    !lines.some((line) => !isOrderGiftCode(line.code));
  return { items, subtotal, missing, hasOnHoldItems, hasSoldOutItems, disabled };
}
