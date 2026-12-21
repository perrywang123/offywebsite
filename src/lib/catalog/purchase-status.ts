import { z } from "zod";

export const expectedShipDateSchema = z.iso.date();

export const productPurchaseStatusSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("restocking"),
    expectedShipDate: expectedShipDateSchema.optional().catch(undefined),
  }),
  z.object({ kind: z.literal("on-hold") }),
]);

export type ProductPurchaseStatus = z.infer<typeof productPurchaseStatusSchema>;
