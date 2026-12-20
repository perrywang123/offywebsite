import { getDb } from "@/server/db/client";
import { productDetailImageResponse } from "@/server/product-detail-content/media";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return productDetailImageResponse(getDb(), id);
}
