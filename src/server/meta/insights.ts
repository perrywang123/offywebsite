import { z } from "zod";
import { exactCount, validateReport, type AdLine, type Interval } from "@/lib/meta/comparison";
import { minor } from "../kol/money";
import { checkAdResponse, type ReadConfig } from "./ad-access";
const row = z.object({
  ad_id: z.string(),
  ad_name: z.string(),
  date_start: z.string(),
  date_stop: z.string(),
  spend: z.string(),
  impressions: z.string().optional(),
  inline_link_clicks: z.string().optional(),
  attribution_setting: z.string().optional(),
  actions: z
    .array(
      z.object({
        action_type: z.string(),
        value: z.string().optional(),
        "7d_click": z.string().optional(),
      }),
    )
    .optional(),
});
const responsePage = z.object({
  data: z.array(row),
  paging: z
    .object({
      next: z.string().optional(),
      cursors: z.object({ after: z.string().optional() }).optional(),
    })
    .optional(),
});
export async function fetchInsights(
  period: Interval,
  config: ReadConfig,
  fetcher: typeof fetch = fetch,
) {
  const { account, token, version } = config;
  if (!/^\d{1,30}$/.test(account) || !/^v\d+\.\d+$/.test(version) || !token.trim())
    throw Error("invalid_config");
  const base = "https://graph.facebook.com/" + version + "/act_" + account;
  const signal = AbortSignal.timeout(12000);
  async function read(url: string) {
    const result = await fetcher(url, {
      method: "GET",
      signal,
      redirect: "error",
      cache: "no-store",
      headers: { Authorization: "Bearer " + token },
    });
    await checkAdResponse(result, "insights_unavailable");
    return result.json();
  }
  const info = z
    .object({
      id: z.literal("act_" + account),
      timezone_name: z.string(),
      currency: z.string().regex(/^[A-Z]{3}$/),
    })
    .parse(await read(base + "?fields=id,timezone_name,currency"));
  if (
    ![
      "Asia/Shanghai",
      "Asia/Singapore",
      "Asia/Hong_Kong",
      "Asia/Taipei",
      "Asia/Kuala_Lumpur",
    ].includes(info.timezone_name)
  )
    throw Error("account_timezone");
  async function readReport(onlyClick: boolean) {
    const query = new URLSearchParams({
      level: "ad",
      limit: "200",
      action_report_time: "conversion",
      use_unified_attribution_setting: onlyClick ? "false" : "true",
      ...(onlyClick ? { action_attribution_windows: JSON.stringify(["7d_click"]) } : {}),
      time_range: JSON.stringify({ since: period.from, until: period.to }),
      fields:
        "ad_id,ad_name,date_start,date_stop,spend,impressions,inline_link_clicks,actions,attribution_setting",
    });
    const ads: AdLine[] = [];
    const cursors = new Set<string>();
    let explicitWindow = false;
    for (let i = 0; i < 10; i++) {
      // Never follow a returned URL with a bearer token. Carry only the cursor.
      const { data, paging } = responsePage.parse(await read(base + "/insights?" + query));
      for (const item of data) {
        if (item.date_start !== period.from || item.date_stop !== period.to) throw Error("period");
        const actions =
          item.actions?.filter((a) => a.action_type === "offsite_conversion.fb_pixel_purchase") ??
          [];
        if (actions.length > 1) throw Error("duplicate_metric");
        // Click-only actions can omit value. Require the requested field when a
        // website purchase exists, even if the other window supplies a total.
        const purchases = actions[0]?.[onlyClick ? "7d_click" : "value"];
        if (actions.length && purchases === undefined) throw Error("missing_window");
        // Actions are sparse. Require positive evidence of the requested breakdown
        // in this response before treating absent actions on individual ads as zero.
        if (item.actions?.some((a) => a["7d_click"] !== undefined)) explicitWindow = true;
        ads.push({
          id: item.ad_id,
          name: item.ad_name,
          spend: minor(item.spend, info.currency),
          // Conversion-time reports can include idle rows. validateReport limits
          // an omitted count to zero spend, even when a later purchase is present.
          impressions: item.impressions === undefined ? null : exactCount(item.impressions),
          clicks: exactCount(item.inline_link_clicks ?? "0"),
          purchases: exactCount(purchases ?? "0"),
          attribution: item.attribution_setting || "按广告组设置",
        });
      }
      if (!paging?.next) {
        if (onlyClick && !explicitWindow) throw Error("missing_window");
        return validateReport({ ads, currency: info.currency, website: true });
      }
      const after = paging.cursors?.after;
      if (!after || cursors.has(after)) throw Error("pagination");
      cursors.add(after);
      query.set("after", after);
    }
    throw Error("too_many_ads");
  }
  const original = await readReport(false);
  if (!original.ads.length) return original;
  try {
    const click = await readReport(true);
    const counts = new Map(click.ads.map((a) => [a.id, a.purchases]));
    if (counts.size !== original.ads.length || original.ads.some((a) => !counts.has(a.id)))
      return original;
    return { ...original, ads: original.ads.map((a) => ({ ...a, click7: counts.get(a.id) })) };
  } catch {
    // A failed comparison must never remove the original ad-set totals.
    return original;
  }
}
