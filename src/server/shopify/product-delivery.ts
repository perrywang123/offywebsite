import { z } from "zod";
import { normalizeDeliveryWindow } from "../../lib/catalog/product-delivery";

export const deliveryFields = `
  estimatedDelivery: metafield(namespace: "custom", key: "estimated_delivery") { type value }
`;

const metafield = z.object({ type: z.string(), value: z.string() }).nullish().catch(undefined);
export const deliveryShape = { estimatedDelivery: metafield };

export function readEstimatedDelivery({
  estimatedDelivery,
}: z.infer<z.ZodObject<typeof deliveryShape>>): string | undefined {
  if (estimatedDelivery?.type !== "single_line_text_field") return;
  return normalizeDeliveryWindow(estimatedDelivery.value);
}
