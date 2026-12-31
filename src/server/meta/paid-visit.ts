import { z } from "zod";
import { internalMetaSource, paidTag, type MetaSource } from "@/lib/meta/events";

export const visitSchema = z.object({
  occurredAt: z.iso.datetime({ offset: true }),
  landingPage: z.string().max(8192).nullish(),
  utmParameters: z
    .object({
      source: z.string().nullish(),
      medium: z.string().nullish(),
      content: z.string().nullish(),
    })
    .nullish(),
});

// Both the single-order inspector and the comparison must reject the same conflicts.
// Only allowlisted paid labels may leave this reduction.
export function sourceOf(v: z.infer<typeof visitSchema>) {
  const url = URL.parse(v.landingPage ?? "");
  const params =
    url && ["https:", "http:"].includes(url.protocol) ? url.searchParams : new URLSearchParams();
  const source: MetaSource = {
    utm_source: v.utmParameters?.source ?? params.get("utm_source") ?? undefined,
    utm_medium: v.utmParameters?.medium ?? params.get("utm_medium") ?? undefined,
    utm_content: v.utmParameters?.content ?? params.get("utm_content") ?? undefined,
    ad_id: params.get("ad_id") ?? undefined,
  };
  const tag = paidTag(source);
  const conflict =
    tag.conflict ||
    ["utm_source", "utm_medium", "utm_content", "ad_id", "fbclid"].some(
      (k) => params.getAll(k).length > 1,
    ) ||
    Object.entries(source).some(
      ([k, value]) =>
        new Set([...params.getAll(k), ...(value ? [value] : [])].map((x) => x.toLowerCase())).size >
        1,
    );
  return {
    id: conflict ? null : tag.id,
    ad:
      !conflict && tag.id
        ? {
            id: tag.id,
            at: Date.parse(v.occurredAt),
            source: source.utm_source!,
            medium: source.utm_medium!,
          }
        : null,
    conflict,
    click: /^[A-Za-z0-9_-]{1,400}$/.test(params.get("fbclid") ?? ""),
    internal: internalMetaSource(source),
  };
}
