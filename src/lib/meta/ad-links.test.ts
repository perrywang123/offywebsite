import { it, expect } from "vitest";
import { readAdLinks } from "./ad-links";

it("checks every website destination and URL tag by exact ID without returning raw URLs", () => {
  const id = "120258283339360211";
  const tags = "utm_source=meta&utm_medium=paid_social&ad_id={{ad.id}}&utm_content={{ad.id}}";
  const path = "https://isoffy.com/products/secret?fbclid=never-share";
  const src = [
    "Ad ID\tAd Name\tLink\tURL Tags\tProduct 2 - Link",
    "a:" + id + "\tOne\t" + path + "\t" + tags + "\t",
    "a:12\tTwo\t" + path + "\t" + tags + "\t" + path + "&ad_id=99",
    "a:13\tThree\t" + path + "&utm_medium=paid&ad_id=13\t\t",
    "a:14\tFour\thttps://instagram.com/is.offy\t\t",
    "a:15\tPhoto\t\t\t",
    "a:16\tSix\t" + path + "\t" + tags + "&ad_id=13\t",
    "a:17\tSeven\t" + path + "\tutm_source=meta&utm_medium=paid&ad_id={{campaign.id}}\t",
  ].join("\r\n");
  const result = readAdLinks(src);
  expect(result.map((a) => a.id)).toEqual([id, "12", "13", "14", "15", "16", "17"]);
  expect(result.map((a) => a.status)).toEqual([
    "complete",
    "conflict",
    "missing",
    "external",
    "unknown",
    "conflict",
    "conflict",
  ]);
  expect(result[2].missing).toContain("utm_source");
  expect(JSON.stringify(result)).not.toMatch(/fbclid|secret|https:|never-share/);
  expect(() => readAdLinks(src + "\na:14\tduplicate\t\t\t")).toThrow();
});

it("distinguishes SiteLink from lookalike sources before a click", () => {
  const csv =
    "Ad ID\tLink\tURL Tags\n" +
    "a:12\thttps://isoffy.com/\tutm_source=facebook-SiteLink&utm_medium=paid&utm_content=12";
  expect(readAdLinks(csv)[0].status).toBe("complete");
  expect(readAdLinks(csv.replace("SiteLink", "SiteLinkX"))[0].status).toBe("conflict");
});
