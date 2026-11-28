export const TOTE_GIFT_CODE = "offy-illustrated-tote-bag";
export const TOTE_GIFT_NAME = "OFFY Illustrated Tote Bag";
export const TOTE_GIFT_MINIMUM = 3;
export const SHOPIFY_VARIANT_ID = /^gid:\/\/shopify\/ProductVariant\/\d{1,24}$/;

export function toteGiftPath(variantId?: string) {
  const path = `/products/${TOTE_GIFT_CODE}`;
  return variantId ? `${path}?variant=${variantId.split("/").at(-1)}` : path;
}

export interface ToteGiftStyles {
  optionName: string;
  styles: {
    id: string;
    name: string;
    image: string | null;
    available: boolean;
    priceCents: number;
    currency: string;
  }[];
}
