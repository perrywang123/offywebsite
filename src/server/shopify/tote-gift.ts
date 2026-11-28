import type { Product } from "@/lib/catalog/types";
import { TOTE_GIFT_CODE, TOTE_GIFT_MINIMUM } from "@/lib/tote-gift";
import { TOTE_GIFT_RULE_ID, type GiftRule } from "./gift-rules";
import { readInternalGiftRules } from "./product-gifts";

export async function readToteGiftRule(): Promise<GiftRule | undefined> {
  return (await readInternalGiftRules([TOTE_GIFT_RULE_ID])).find(
    ({ id }) => id === TOTE_GIFT_RULE_ID,
  );
}

function matches(product: Product, variantId: string | undefined, ids: Set<string>) {
  return [product.shopifyProductId, variantId, ...(product.shopifyCollectionIds ?? [])].some(
    (id) => id !== undefined && ids.has(id),
  );
}

export function toteGiftEligibility(
  gift: Product | undefined,
  purchases: readonly { product: Product; quantity: number }[],
  rule: GiftRule | undefined,
) {
  if (
    gift?.code !== TOTE_GIFT_CODE ||
    gift.isUpcoming ||
    !gift.toteGift ||
    rule?.id !== TOTE_GIFT_RULE_ID ||
    rule.minimum !== TOTE_GIFT_MINIMUM ||
    rule.usesPerOrderLimit !== 1
  )
    return null;

  const qualifying = new Set(rule.qualifying);
  const rewards = new Set(rule.rewards);
  const qualifyingQuantity = purchases.reduce((total, { product, quantity }) => {
    if (
      product.code === TOTE_GIFT_CODE ||
      !product.shopifyVariantId ||
      !product.isAvailable ||
      product.isUpcoming ||
      product.isQuoteOnly ||
      product.priceCents <= 0 ||
      !matches(product, product.shopifyVariantId, qualifying)
    )
      return total;
    return total + Math.min(quantity, product.maxQuantityPerOrder ?? quantity);
  }, 0);

  return {
    qualifyingQuantity,
    availableVariantIds: gift.toteGift.styles
      .filter((style) => style.available && matches(gift, style.id, rewards))
      .map(({ id }) => id),
  };
}
