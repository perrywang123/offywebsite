// @vitest-environment node
import { expect, it } from "vitest";
import sharp from "sharp";
import { statSync } from "node:fs";
import { teaserSeries, upcomingIps } from "./brand";
import nextConfig from "../../../next.config";

it("keeps the local artwork accessible at legacy URLs with the original dimensions and transparency", async () => {
  const rewrites = await nextConfig.rewrites?.();
  if (!Array.isArray(rewrites)) throw Error("Missing artwork compatibility routes");
  // Completely opaque PNGs can drop their all-255 alpha channel in lossless WebP.
  const images = [
    ["home/teaser-doll", 2963, 2182, true],
    ["home/collab-ips", 2858, 1060, true],
    ["home/upcoming-kitty", 980, 1108, true],
    ["home/upcoming-butterfly", 843, 1121, true],
    ["hero/promo/doll", 1590, 954, false],
    ["bag-charm/hero-left", 1888, 1888, false],
    ["bag-charm/hero-right", 608, 1496, false],
    ["bag-charm/prod-1", 991, 1321, false],
    ["bag-charm/prod-2", 946, 946, false],
    ["bag-charm/prod-3", 974, 852, true],
    ["bag-charm/prod-4", 875, 1076, false],
    ["bag-charm/prod-5", 928, 1237, false],
    ["bag-charm/prod-6", 976, 976, false],
  ] as const;
  let total = 0;
  for (const [key, width, height, hasAlpha] of images) {
    const asset = "/assets/" + key;
    expect(rewrites).toContainEqual({ source: asset + ".png", destination: asset + ".webp" });
    const path = "public" + asset + ".webp";
    const meta = await sharp(path).metadata();
    expect(meta).toMatchObject({ width, height, hasAlpha, format: "webp" });
    total += statSync(path).size;
  }
  expect(total).toBeLessThan(17 * 1024 * 1024);
});

it("uses webp for the bag charm showcase and upcoming covers", () => {
  const urls = [
    teaserSeries.heroLeft,
    teaserSeries.heroRight,
    ...teaserSeries.items.map((x) => x.image),
    ...upcomingIps.map((x) => x.image),
  ];
  for (const url of urls) expect(url).toMatch(/\.webp$/);
});
