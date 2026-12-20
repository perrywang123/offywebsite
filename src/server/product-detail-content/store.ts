import { cache } from "react";
import { eq, inArray } from "drizzle-orm";
import {
  defaultProductDetailContent,
  productDetailContentVersionSchema,
  productDetailMediaPrefix,
  type ProductDetailContentVersion,
} from "@/lib/product-detail-content";
import { getDb } from "@/server/db/client";
import { productDetailContent, productDetailImages } from "@/server/db/schema";
import { AccessError } from "@/server/kol/auth";
import { audit } from "@/server/kol/core";
import type { Db } from "@/server/kol/db";

const detailId = 1;

export function loadProductDetailContent(db: Db): ProductDetailContentVersion {
  const row = db
    .select({ content: productDetailContent.content, revision: productDetailContent.revision })
    .from(productDetailContent)
    .where(eq(productDetailContent.id, detailId))
    .get();
  return row
    ? productDetailContentVersionSchema.parse(row)
    : { revision: 0, content: defaultProductDetailContent() };
}

export const getPublishedProductDetailContent = cache(() => {
  try {
    return loadProductDetailContent(getDb()).content;
  } catch (error) {
    // A fresh local database can render product pages before migrations are applied.
    if (!(
      error instanceof Error && error.message.includes("no such table: product_detail_content")
    )) {
      console.warn("[product-detail] Could not read published content");
    }
    return defaultProductDetailContent();
  }
});

export function publishProductDetailContent(
  db: Db,
  input: unknown,
  adminId: string,
): ProductDetailContentVersion {
  const edit = productDetailContentVersionSchema.parse(input);
  const current = loadProductDetailContent(db);
  if (current.revision !== edit.revision) throw new AccessError("product_detail_changed", 409);

  const mediaIds = [
    ...new Set(
      edit.content.guides.items
        .map((item) => item.image)
        .filter((image) => image.startsWith(productDetailMediaPrefix))
        .map((image) => image.slice(productDetailMediaPrefix.length)),
    ),
  ];

  return db.transaction(
    (tx) => {
      const latest = loadProductDetailContent(tx);
      if (latest.revision !== edit.revision) throw new AccessError("product_detail_changed", 409);

      if (mediaIds.length) {
        const updated = tx
          .update(productDetailImages)
          .set({ published: true })
          .where(inArray(productDetailImages.id, mediaIds))
          .run();
        if (updated.changes !== mediaIds.length)
          throw new AccessError("product_detail_image_missing", 400);
      }

      const published: ProductDetailContentVersion = {
        content: edit.content,
        revision: edit.revision + 1,
      };
      tx.insert(productDetailContent)
        .values({ id: detailId, ...published })
        .onConflictDoUpdate({ target: productDetailContent.id, set: published })
        .run();
      audit(tx, adminId, "product_detail.publish", String(detailId), {
        revision: published.revision,
        guidesEnabled: edit.content.guides.enabled,
        guidesSource: edit.content.guides.source,
        specsDisplay: edit.content.specs.display,
      });
      return published;
    },
    { behavior: "immediate" },
  );
}
