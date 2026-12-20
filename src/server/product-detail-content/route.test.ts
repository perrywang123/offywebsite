// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import { productDetailMediaPrefix } from "@/lib/product-detail-content";
import { testDb } from "@/server/kol/test-db";
import type { Db } from "@/server/kol/db";

const state = vi.hoisted(() => ({ db: null as Db | null }));

vi.mock("@/server/kol/database", () => ({ getKolDb: () => state.db! }));
vi.mock("@/server/db/client", () => ({ getDb: () => state.db! }));
vi.mock("@/server/kol/auth", async (original) => ({
  ...(await original<typeof import("@/server/kol/auth")>()),
  requireIngress: vi.fn(),
  requireMutation: vi.fn(),
  requireAdmin: () => ({ id: "admin-route", email: "admin@offy.test" }),
}));

import { GET as adminGet, POST as adminPost } from "@/app/api/admin/kol/[[...path]]/route";
import { GET as publicMediaGet } from "@/app/api/product-detail-media/[id]/route";

beforeEach(() => {
  state.db = testDb();
});

it("serves GET/POST product-detail config, draft preview media, and published public media", async () => {
  const initialRes = await adminGet(new Request("https://offy.test/api/admin/kol/product-detail"), {
    params: Promise.resolve({ path: ["product-detail"] }),
  });
  expect(initialRes.status).toBe(200);
  const initial = await initialRes.json();
  expect(initial.revision).toBe(0);

  const png = await sharp({
    create: { width: 800, height: 1000, channels: 3, background: { r: 240, g: 240, b: 240 } },
  })
    .png()
    .toBuffer();

  const uploadRes = await adminPost(
    new Request("https://offy.test/api/admin/kol/product-detail/media", {
      method: "POST",
      headers: { "content-type": "image/png" },
      body: new Uint8Array(png),
    }),
    { params: Promise.resolve({ path: ["product-detail", "media"] }) },
  );
  expect(uploadRes.status).toBe(200);
  const uploaded = await uploadRes.json();
  const id = uploaded.image.slice(productDetailMediaPrefix.length);

  // Draft preview succeeds in admin, 404 publicly
  const draftRes = await adminGet(
    new Request(`https://offy.test/api/admin/kol/product-detail/media/${id}`),
    { params: Promise.resolve({ path: ["product-detail", "media", id] }) },
  );
  expect(draftRes.status).toBe(200);
  const prePublicRes = await publicMediaGet(
    new Request(`https://offy.test/api/product-detail-media/${id}`),
    { params: Promise.resolve({ id }) },
  );
  expect(prePublicRes.status).toBe(404);

  // Publish config with custom guide image and hidden specs
  initial.content.guides.source = "custom";
  initial.content.guides.items[0] = {
    id: "size-guide",
    image: uploaded.image,
    alt: "Uploaded size guide",
    width: uploaded.width,
    height: uploaded.height,
    enabled: true,
  };
  initial.content.guides.items[1].enabled = false;
  initial.content.specs.display = "hidden";

  const publishRes = await adminPost(
    new Request("https://offy.test/api/admin/kol/product-detail", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(initial),
    }),
    { params: Promise.resolve({ path: ["product-detail"] }) },
  );
  expect(publishRes.status).toBe(200);
  const published = await publishRes.json();
  expect(published.revision).toBe(1);

  // Public media now returns 200 immutable WebP
  const postPublicRes = await publicMediaGet(
    new Request(`https://offy.test/api/product-detail-media/${id}`),
    { params: Promise.resolve({ id }) },
  );
  expect(postPublicRes.status).toBe(200);
  expect(postPublicRes.headers.get("content-type")).toBe("image/webp");
});
