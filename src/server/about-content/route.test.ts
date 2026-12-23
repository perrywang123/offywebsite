// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";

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
import { GET as publicMediaGet } from "@/app/api/about-media/[id]/route";

beforeEach(() => {
  state.db = testDb();
});

const ctx = (...parts: string[]) => ({ params: Promise.resolve({ path: ["about", ...parts] }) });
it("protects private images until publication and checks their actual dimensions", async () => {
  const url = "https://offy.test/api/admin/kol/about";
  const initial = await (await adminGet(new Request(url), ctx())).json();
  const file = await sharp({ create: { width: 55, height: 80, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  const upload = (data: Uint8Array<ArrayBuffer>) =>
    adminPost(new Request(url + "/media", { method: "POST", body: data }), ctx("media"));
  expect((await upload(new Uint8Array(4))).status).toBe(400);
  const img = await (await upload(new Uint8Array(file))).json();
  const id = img.src.split("/").pop();
  const read = () => publicMediaGet(new Request(url), { params: Promise.resolve({ id }) });
  expect((await adminGet(new Request(url), ctx("media", id))).status).toBe(200);
  const content = initial.draft;
  content.looks[0] = { ...img, alt: "New character" };
  const save = (mode: string, version: number) =>
    adminPost(
      new Request(url, { method: "POST", body: JSON.stringify({ version, content }) }),
      ctx(mode),
    );
  expect((await save("draft", 0)).status).toBe(200);
  expect((await read()).status).toBe(404);
  content.looks[0].width++;
  expect((await save("publish", 1)).status).toBe(400);
  expect((await read()).status).toBe(404);
  content.looks[0].width--;
  expect((await save("publish", 1)).status).toBe(200);
  expect((await read()).headers.get("content-type")).toBe("image/webp");
  expect((await save("draft", 1)).status).toBe(409);
});
