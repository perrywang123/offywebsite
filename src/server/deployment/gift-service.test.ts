// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("keeps the gift service private, probes the signed endpoint before storefront replacement", () => {
  const compose = readFileSync("docker-compose.prod.yml", "utf8");
  const reader = compose.split("\n  gift-reader:")[1]?.split(/\n  [a-z-]+:/)[0];
  expect(reader).toContain("scripts/gift-reader.cjs");
  expect(reader).toContain("read_only: true");
  expect(reader).not.toMatch(/ports:|volumes:|KOL_|META_|DATABASE_URL|privileged:/);
  const script = readFileSync("deploy/update.sh", "utf8");
  const probe = script.indexOf("scripts/gift-reader.cjs --check");
  expect(probe).toBeGreaterThan(script.indexOf("backup-db.mjs"));
  expect(probe).toBeLessThan(script.indexOf("up -d --no-build --no-deps app"));
});
