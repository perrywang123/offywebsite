import { TOTE_GIFT_CODE, TOTE_GIFT_NAME } from "./tote-gift";

export const SWAN_QUEEN_GIFT_CODE = "swan-princess";
export const orderGiftNames = {
  [TOTE_GIFT_CODE]: TOTE_GIFT_NAME,
  [SWAN_QUEEN_GIFT_CODE]: "SWAN QUEEN",
} as const;
export type OrderGiftCode = keyof typeof orderGiftNames;

export function isOrderGiftCode(code: string): code is OrderGiftCode {
  return code === TOTE_GIFT_CODE || code === SWAN_QUEEN_GIFT_CODE;
}
