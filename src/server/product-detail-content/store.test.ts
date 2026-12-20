// @vitest-environment node
import { expect, it } from "vitest";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { kolAudit } from "@/server/db/schema";
import { testDb } from "@/server/kol/test-db";
import { productDetailMediaPrefix } from "@/lib/product-detail-content";
import { loadProductDetailContent, publishProductDetailContent } from "./store";
import { productDetailImageResponse, storeProductDetailImage } from "./media";

async function pngBuffer(width = 640, height = 800) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 245, g: 242, b: 236 } },
  })
    .png()
    .toBuffer();
}

it("prefills default configuration without an existing row", () => {
  const { revision, content } = loadProductDetailContent(testDb());
  expect(revision).toBe(0);
  expect(content.guides.enabled).toBe(true);
  expect(content.guides.source).toBe("shopify");
  expect(content.specs.display).toBe("collapsed");
  expect(content.specs.items).toHaveLength(4);
});

it("uploads WebP images with dimensions, guards unpublished drafts, and publishes atomically", async () => {
  const db = testDb();
  const body = await pngBuffer(720, 960);
  const upload = await storeProductDetailImage(
    db,
    new Request("http://localhost/api/admin/kol/product-detail/media", {
      method: "POST",
      headers: { "content-type": "image/png" },
      body: new Uint8Array(body),
    }),
  );

  expect(upload.image.startsWith(productDetailMediaPrefix)).toBe(true);
  expect(upload.width).toBe(720);
  expect(upload.height).toBe(960);

  const id = upload.image.slice(productDetailMediaPrefix.length);
  // Unpublished draft: 404 publicly, 200 in authenticated editor preview
  expect(productDetailImageResponse(db, id, false).status).toBe(404);
  const preview = productDetailImageResponse(db, id, true);
  expect(preview.status).toBe(200);
  expect(preview.headers.get("content-type")).toBe("image/webp");
  expect(preview.headers.get("cache-control")).toBe("no-store, private");

  const edit = loadProductDetailContent(db);
  edit.content.guides.source = "custom";
  edit.content.guides.items[0] = {
    id: "size-guide",
    image: upload.image,
    alt: "Custom size chart",
    width: upload.width,
    height: upload.height,
    enabled: true,
  };
  edit.content.guides.items[1].enabled = false;
  edit.content.specs.display = "expanded";
  edit.content.specs.heading = "Sizing & Shipping";

  const published = publishProductDetailContent(db, edit, "admin-1");
  expect(published.revision).toBe(1);
  expect(loadProductDetailContent(db)).toEqual(published);

  // Public route now serves immutable WebP
  const pubRes = productDetailImageResponse(db, id, false);
  expect(pubRes.status).toBe(200);
  expect(pubRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");

  // Audit entry recorded
  const audits = db
    .select()
    .from(kolAudit)
    .where(eq(kolAudit.action, "product_detail.publish"))
    .all();
  expect(audits).toHaveLength(1);
  expect(audits[0].actor).toBe("admin-1");

  // Stale revision conflicts with 409
  expect(() => publishProductDetailContent(db, edit, "admin-1")).toThrow("product_detail_changed");
});

it("rejects missing uploaded media IDs and invalid image payloads", async () => {
  const db = testDb();
  await expect(
    storeProductDetailImage(
      db,
      new Request("http://localhost/api/admin/kol/product-detail/media", {
        method: "POST",
        body: "not-an-image",
      }),
    ),
  ).rejects.toThrow("product_detail_image_invalid");

  const edit = loadProductDetailContent(db);
  edit.content.guides.source = "custom";
  edit.content.guides.items[0].image = `${productDetailMediaPrefix}${"f".repeat(64)}`;
  edit.content.guides.items[1].enabled = false;
  expect(() => publishProductDetailContent(db, edit, "admin-1")).toThrow(
    "product_detail_image_missing",
  );
});
