import { z } from "zod";

export const restockingField = `productStatus: metafield(namespace: "custom", key: "product_status") { type value }`;

const productStatusSchema = z
  .object({ type: z.string(), value: z.string() })
  .nullish()
  .catch(undefined);
export const restockingShape = { productStatus: productStatusSchema };

export function readRestocking({
  productStatus,
}: {
  productStatus?: z.infer<typeof productStatusSchema>;
}) {
  return (
    productStatus?.type === "single_line_text_field" &&
    productStatus.value.trim().toLowerCase() === "restocking"
  );
}
