import { checkAdGrant, type ReadConfig } from "./ad-access";
import { z } from "zod";

const names = ["AddToCart", "InitiateCheckout", "Purchase"] as const;
const percent = z
  .object({ percentage: z.number().min(0).max(100) })
  .transform((row) => row.percentage)
  .nullable()
  .catch(null);
const event = z.object({
  event_name: z.enum(names),
  event_coverage: percent,
  dedupe_key_feedback: z
    .array(z.object({ dedupe_key: z.string(), overall_browser_coverage_from_dedupe_key: percent }))
    .catch([]),
});
export type EventQuality = {
  name: (typeof names)[number];
  coverage: number | null;
  browserId: number | null;
};

// Quality is dataset-wide. It cannot prove receipt or deduplication of an individual order.
export async function readEventQuality(
  config: ReadConfig & { pixel: string; systemUser?: string },
  fetcher: typeof fetch = fetch,
): Promise<EventQuality[] | null> {
  if (!/^\d{1,30}$/.test(config.pixel) || !config.token || !config.account) return null;
  try {
    await checkAdGrant(config, config.systemUser, fetcher);
    const url = new URL("https://graph.facebook.com/" + config.version + "/dataset_quality");
    url.search = new URLSearchParams({
      dataset_id: config.pixel,
      fields: "web{event_name,event_coverage,dedupe_key_feedback}",
    }).toString();
    const response = await fetcher(url.toString(), {
      method: "GET",
      headers: { Authorization: "Bearer " + config.token },
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const { web } = z.object({ web: z.array(z.unknown()).max(500) }).parse(await response.json());
    const rows: EventQuality[] = [];
    for (const item of web) {
      const result = event.safeParse(item);
      if (!result.success) continue;
      const row = result.data;
      if (rows.some((x) => x.name === row.event_name)) return null;
      const key = row.dedupe_key_feedback.find((v) => v.dedupe_key === "event_id");
      rows.push({
        name: row.event_name,
        coverage: row.event_coverage,
        browserId: key?.overall_browser_coverage_from_dedupe_key ?? null,
      });
    }
    return rows.length ? rows : null;
  } catch {
    return null;
  }
}
