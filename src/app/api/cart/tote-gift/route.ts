import { TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { POST as checkOrderGift } from "../order-gift/[code]/route";

export function POST(request: Request) {
  return checkOrderGift(request, { params: Promise.resolve({ code: TOTE_GIFT_CODE }) });
}
