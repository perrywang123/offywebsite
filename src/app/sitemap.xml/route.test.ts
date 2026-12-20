// @vitest-environment node
import { expect, it, vi } from "vitest";
vi.mock("@/server/catalog/sitemap", () => ({ sitemapEntries: vi.fn() }));
import { sitemapEntries } from "@/server/catalog/sitemap";
import { GET } from "./route";
it("returns 503 without a partial XML document on upstream failure", async () => {
  vi.mocked(sitemapEntries).mockRejectedValue(new Error("timeout"));
  const r = await GET();
  expect(r.status).toBe(503);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect(await r.text()).not.toContain("<urlset");
});
it("escapes verified URLs, emits image sitemap tags and lastmod when present, and avoids persistent sitemap caching", async () => {
  vi.mocked(sitemapEntries).mockResolvedValue([
    {
      url: "https://example.com/?a=1&b=2",
      alternates: {
        languages: {
          en: "https://example.com/?a=1&b=2",
          "x-default": "https://example.com/?a=1&b=2",
        },
      },
      lastModified: "2026-12-18T10:00:00Z",
      image: "https://cdn.shopify.com/mint.jpg?v=1&w=800",
      imageTitle: "MINT & BREEZE",
    },
  ]);
  const r = await GET();
  expect(r.status).toBe(200);
  const xml = await r.text();
  expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
  expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  for (const language of ["en", "x-default"]) {
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="' +
        language +
        '" href="https://example.com/?a=1&amp;b=2"',
    );
  }
  expect(xml).toContain("<lastmod>2026-12-18T10:00:00Z</lastmod>");
  expect(xml).toContain("<image:loc>https://cdn.shopify.com/mint.jpg?v=1&amp;w=800</image:loc>");
  expect(xml).toContain("<image:title>MINT &amp; BREEZE</image:title>");
  expect(r.headers.get("cache-control")).toBe("no-store");
});
