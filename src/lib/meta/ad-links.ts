import { parseCsv } from "@/lib/collabs/reports";
import type { AdsReport } from "./comparison";
import { metaIdPattern, metaPaidMedia, metaPaidSources } from "./events";

export const auditLabels = {
  complete: "参数齐全",
  conflict: "参数冲突或不受支持",
  external: "站外链接",
  unknown: "目标地址待核对",
  missing: "导出中缺参数",
  absent: "配置未导出",
};
export type AdLink = {
  id: string;
  archived?: boolean;
  status: keyof typeof auditLabels;
  missing: string[];
  destinations: number;
};

// Report and link loaders validate unique string IDs. Count spend once per ad, not per URL.
export function reviewAdSpend(report: AdsReport, links: Map<string, AdLink>) {
  const review = new Set<string>();
  let paid = 0,
    total = 0,
    flagged = 0,
    unknown = 0,
    unverified = 0;
  const rows = [...report.ads].sort((a, b) => b.spend - a.spend);
  for (const ad of rows) {
    if (!ad.spend) continue;
    paid++;
    total += ad.spend;
    const status = links.get(ad.id)?.status;
    if (!status || status === "unknown" || status === "absent") {
      unknown++;
      unverified += ad.spend;
    } else if (status === "missing" || status === "conflict") {
      review.add(ad.id);
      flagged += ad.spend;
    }
  }
  return { rows, review, paid, total, flagged, unknown, unverified };
}
const destination = /^(?:(?:Product \d+ - )?(?:Call To Action )?Link|Additional Link \d+)$/i;

// Meta bulk exports contain ad IDs prefixed with "a:" and may contain several carousel URLs.
// Never send the creative, tokens, landing URLs or raw tag values to the report server.
export function readAdLinks(text: string): AdLink[] {
  const { headers, rows } = parseCsv(text, "ad-config");
  const keys = headers.map((h) => h.trim().toLowerCase());
  const idIndex = keys.indexOf("ad id"),
    tagIndex = keys.indexOf("url tags");
  const columns = keys.flatMap((k, i) => (destination.test(k) ? [i] : []));
  if (idIndex < 0 || tagIndex < 0 || !columns.length || new Set(keys).size !== keys.length)
    throw Error("invalid_config");
  const seen = new Set<string>();
  return rows.map((row) => {
    const id = row[idIndex].trim().replace(/^a:/, "");
    if (!metaIdPattern.test(id) || seen.has(id)) throw Error("invalid_ad");
    seen.add(id);
    return auditAdLinks(
      id,
      row[tagIndex],
      columns.map((i) => row[i]),
    );
  });
}

// Share the rules between local exports and the server's read-only API projection.
export function auditAdLinks(id: string, tracking: string, links: string[]): AdLink {
  const tags = new URLSearchParams(tracking.trim().replace(/^[?&]/, ""));
  const urls = new Set(links.map((url) => url.trim()).filter(Boolean));
  const missing = new Set<string>();
  let conflict = false,
    unknown = !urls.size,
    destinations = 0;
  for (const raw of urls) {
    const url = URL.parse(raw);
    if (!url || !["http:", "https:"].includes(url.protocol)) {
      unknown = true;
      continue;
    }
    if (!["isoffy.com", "www.isoffy.com"].includes(url.hostname)) continue;
    destinations++;
    const values = (key: string) => [...url.searchParams.getAll(key), ...tags.getAll(key)];
    for (const [key, allowed] of [
      ["utm_source", metaPaidSources],
      ["utm_medium", metaPaidMedia],
    ] as const) {
      const v = values(key);
      if (!v.length || !v[0]) missing.add(key);
      if (v.length > 1 || v.some((x) => !allowed.includes(x.toLowerCase()))) conflict = true;
    }
    const ad = values("ad_id"),
      content = values("utm_content");
    const identifies = (v: string) => v === id || v === "{{ad.id}}";
    if (!ad.some(identifies) && !content.some(identifies)) missing.add("ad_id");
    if (
      ad.length > 1 ||
      content.length > 1 ||
      ad.some((v) => !identifies(v)) ||
      content.some((v) => (metaIdPattern.test(v) || v.includes("{{")) && !identifies(v))
    )
      conflict = true;
  }
  return {
    id,
    destinations,
    missing: [...missing],
    status: conflict
      ? "conflict"
      : missing.size
        ? "missing"
        : unknown
          ? "unknown"
          : destinations
            ? "complete"
            : "external",
  };
}
