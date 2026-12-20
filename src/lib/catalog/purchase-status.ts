import { z } from "zod";

export const expectedShipDateSchema = z.iso.date();

export const productPurchaseStatusSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("restocking"),
    // Only set when Shopify explicitly accepts orders for a first release.
    firstRelease: z.literal(true).optional(),
    expectedShipDate: expectedShipDateSchema.optional().catch(undefined),
  }),
  z.object({ kind: z.literal("on-hold") }),
]);

export type ProductPurchaseStatus = z.infer<typeof productPurchaseStatusSchema>;
