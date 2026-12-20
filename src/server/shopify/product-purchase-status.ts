import { z } from "zod";
import {
  expectedShipDateSchema,
  type ProductPurchaseStatus,
} from "../../lib/catalog/purchase-status";

export const purchaseStatusFields = `
  productStatus: metafield(namespace: "custom", key: "product_status") { type value }
  expectedShipDate: metafield(namespace: "custom", key: "expected_ship_date") { type value }
`;

const metafield = z.object({ type: z.string(), value: z.string() }).nullish().catch(undefined);
export const purchaseStatusShape = { productStatus: metafield, expectedShipDate: metafield };

export function readPurchaseStatus({
  productStatus,
  expectedShipDate,
}: z.infer<z.ZodObject<typeof purchaseStatusShape>>): ProductPurchaseStatus | undefined {
  if (productStatus?.type !== "single_line_text_field") return;
  const status = productStatus.value.trim().toLowerCase().replace(/\s+/g, " ");
  if (status === "on hold" || status === "on-hold") return { kind: "on-hold" };
  const firstRelease = status === "preorder" || status === "pre-order";
  if (!firstRelease && status !== "restocking" && status !== "redstocking") return;

  const date = expectedShipDateSchema.safeParse(
    expectedShipDate?.type === "date" ? expectedShipDate.value : undefined,
  );
  return {
    kind: "restocking",
    ...(firstRelease ? { firstRelease: true as const } : {}),
    ...(date.success ? { expectedShipDate: date.data } : {}),
  };
}
