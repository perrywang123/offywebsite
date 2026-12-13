import type { Product } from "@/lib/catalog/types";
import { isOrderGiftCode, SWAN_QUEEN_GIFT_CODE, type OrderGiftCode } from "@/lib/order-gifts";
import { TOTE_GIFT_CODE, TOTE_GIFT_MINIMUM } from "@/lib/tote-gift";
import { SWAN_QUEEN_GIFT_RULE_ID, TOTE_GIFT_RULE_ID, type GiftRule } from "./gift-rules";
import { readInternalGiftRules } from "./product-gifts";

const ruleByGift: Record<OrderGiftCode, string> = {
  [TOTE_GIFT_CODE]: TOTE_GIFT_RULE_ID,
  [SWAN_QUEEN_GIFT_CODE]: SWAN_QUEEN_GIFT_RULE_ID,
};

export function readOrderGiftRules(codes: readonly OrderGiftCode[]): Promise<GiftRule[]> {
  return readInternalGiftRules(codes.map((code) => ruleByGift[code]));
}

function matches(product: Product, variantId: string | undefined, ids: Set<string>) {
  return [product.shopifyProductId, variantId, ...(product.shopifyCollectionIds ?? [])].some(
    (id) => id !== undefined && ids.has(id),
  );
}

export function orderGiftEligibility(
  gift: Product | undefined,
  purchases: readonly { product: Product; quantity: number }[],
  rules: readonly GiftRule[],
) {
  const code = gift?.code;
  if (
    !gift ||
    !code ||
    !isOrderGiftCode(code) ||
    gift.isUpcoming ||
    gift.isQuoteOnly ||
    gift.purchaseStatus?.kind === "on-hold"
  )
    return null;
  const rule = rules.find(({ id }) => id === ruleByGift[code]);
  if (!rule) return null;
  if (
    gift.code === TOTE_GIFT_CODE &&
    (!gift.toteGift || rule.minimum !== TOTE_GIFT_MINIMUM || rule.usesPerOrderLimit !== 1)
  )
    return null;

  const qualifying = new Set(rule.qualifying);
  const rewards = new Set(rule.rewards);
  const totals = new Map<string, { quantity: number; limit?: 1 }>();
  for (const { product, quantity } of purchases) {
    if (
      isOrderGiftCode(product.code) ||
      !product.shopifyVariantId ||
      !product.isAvailable ||
      product.purchaseStatus?.kind === "on-hold" ||
      product.isUpcoming ||
      product.isQuoteOnly ||
      product.priceCents <= 0 ||
      !matches(product, product.shopifyVariantId, qualifying)
    )
      continue;
    const identity = product.shopifyProductId ?? product.shopifyVariantId;
    const total = totals.get(identity) ?? { quantity: 0 };
    total.quantity += quantity;
    total.limit ??= product.maxQuantityPerOrder;
    totals.set(identity, total);
  }
  const qualifyingQuantity = [...totals.values()].reduce(
    (sum, { quantity, limit }) => sum + Math.min(quantity, limit ?? quantity),
    0,
  );
  const variants =
    gift.code === TOTE_GIFT_CODE
      ? (gift.toteGift?.styles ?? [])
      : gift.shopifyVariantId
        ? [{ id: gift.shopifyVariantId, available: gift.isAvailable }]
        : [];
  return {
    minimum: rule.minimum,
    qualifyingQuantity,
    availableVariantIds: variants
      .filter((style) => style.available && matches(gift, style.id, rewards))
      .map(({ id }) => id),
  };
}
