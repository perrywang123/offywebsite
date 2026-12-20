import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import {
  productDetailImageByteLimit,
  productDetailImageMaxEdge,
  productDetailMediaId,
  productDetailMediaPrefix,
} from "@/lib/product-detail-content";
import { productDetailImages } from "@/server/db/schema";
import { AccessError } from "@/server/kol/auth";
import type { Db } from "@/server/kol/db";

async function readImage(request: Request) {
  if (Number(request.headers.get("content-length")) > productDetailImageByteLimit)
    throw new AccessError("product_detail_image_too_large", 413);
  if (!request.body) throw new AccessError("product_detail_image_invalid", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > productDetailImageByteLimit) {
        await reader.cancel();
        throw new AccessError("product_detail_image_too_large", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export async function storeProductDetailImage(db: Db, request: Request) {
  const input = await readImage(request);
  let bytes: Buffer;
  let width = 1080;
  let height = 1350;
  try {
    const image = sharp(input, { limitInputPixels: 4096 * 4096, failOn: "warning" });
    const { format, pages } = await image.metadata();
    if (!format || !["jpeg", "png", "webp", "heif"].includes(format) || (pages ?? 1) > 1)
      throw new Error("unsupported_image");
    const output = await image
      .rotate()
      .resize(productDetailImageMaxEdge, productDetailImageMaxEdge, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 86 })
      .toBuffer({ resolveWithObject: true });
    bytes = output.data;
    width = output.info.width;
    height = output.info.height;
  } catch {
    throw new AccessError("product_detail_image_invalid", 400);
  }
  const id = createHash("sha256").update(bytes).digest("hex");
  db.insert(productDetailImages).values({ id, bytes, width, height }).onConflictDoNothing().run();
  return { image: `${productDetailMediaPrefix}${id}`, width, height };
}

export function productDetailImageResponse(db: Db, id: string, editorPreview = false) {
  const row =
    productDetailMediaId.test(id) &&
    db
      .select({ bytes: productDetailImages.bytes })
      .from(productDetailImages)
      .where(
        and(
          eq(productDetailImages.id, id),
          editorPreview ? undefined : eq(productDetailImages.published, true),
        ),
      )
      .get();
  if (!row) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(row.bytes), {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": editorPreview ? "no-store, private" : "public, max-age=31536000, immutable",
    },
  });
}
