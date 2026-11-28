import { z } from "zod";
import { pickCountry } from "@/lib/geo";
import { SHOPIFY_VARIANT_ID, TOTE_GIFT_CODE } from "@/lib/tote-gift";
import { getLiveProductByCode } from "@/server/catalog/live";
import { readToteGiftRule, toteGiftEligibility } from "@/server/shopify/tote-gift";

const headers = { "Cache-Control": "no-store" };
const itemsSchema = z
  .array(
    z.object({
      code: z.string().min(1).max(200),
      quantity: z.number().int().min(1).max(99),
      variantId: z.string().regex(SHOPIFY_VARIANT_ID).optional(),
    }),
  )
  .max(50);

export async function POST(request: Request) {
  const country = pickCountry(request.headers);
  const expected = request.headers.get("X-Offy-Expected-Country");
  if (expected && expected !== country)
    return Response.json({ error: "destination_changed" }, { status: 409, headers });
  const items = itemsSchema.safeParse(await request.json().catch(() => null));
  if (!items.success) return Response.json({ error: "invalid_request" }, { status: 400, headers });

  const quantities = new Map<string, number>();
  for (const { code, quantity, variantId } of items.data) {
    if (code !== TOTE_GIFT_CODE && !variantId)
      quantities.set(code, (quantities.get(code) ?? 0) + quantity);
  }

  try {
    const [gift, rule, purchases] = await Promise.all([
      getLiveProductByCode(TOTE_GIFT_CODE, country),
      readToteGiftRule(),
      Promise.all(
        [...quantities].map(async ([code, quantity]) => {
          const product = await getLiveProductByCode(code, country);
          return product ? [{ product, quantity }] : [];
        }),
      ),
    ]);
    const eligibility = toteGiftEligibility(gift, purchases.flat(), rule);
    if (eligibility) return Response.json(eligibility, { headers });
  } catch {
    // Only allow claims with current Shopify facts.
  }
  return Response.json({ error: "gift_rules_unavailable" }, { status: 503, headers });
}
