import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { aboutImageLimit, aboutMediaId, aboutMediaPrefix } from "@/lib/content/about-config";
import { aboutImages } from "@/server/db/schema";
import { AccessError } from "@/server/kol/auth";
import type { Db } from "@/server/kol/db";

async function readImage(request: Request) {
  if (Number(request.headers.get("content-length")) > aboutImageLimit)
    throw new AccessError("about_image_too_large", 413);
  if (!request.body) throw new AccessError("about_image_invalid", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > aboutImageLimit) {
        await reader.cancel();
        throw new AccessError("about_image_too_large", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export async function storeAboutImage(db: Db, request: Request) {
  const input = await readImage(request);
  let bytes: Buffer;
  let width: number;
  let height: number;
  try {
    const image = sharp(input, { limitInputPixels: 40000000, failOn: "warning" });
    const { format, pages } = await image.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format) || (pages ?? 1) > 1)
      throw new Error("unsupported_image");
    const output = await image
      .rotate()
      .resize(3000, 3000, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 92 })
      .toBuffer({ resolveWithObject: true });
    bytes = output.data;
    width = output.info.width;
    height = output.info.height;
  } catch {
    throw new AccessError("about_image_invalid", 400);
  }
  const id = createHash("sha256").update(bytes).digest("hex");
  db.insert(aboutImages).values({ id, bytes, width, height }).onConflictDoNothing().run();
  return { src: `${aboutMediaPrefix}${id}`, width, height };
}

export function aboutImageResponse(db: Db, id: string, editorPreview = false) {
  const row =
    aboutMediaId.test(id) &&
    db
      .select({ bytes: aboutImages.bytes })
      .from(aboutImages)
      .where(
        and(eq(aboutImages.id, id), editorPreview ? undefined : eq(aboutImages.published, true)),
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
