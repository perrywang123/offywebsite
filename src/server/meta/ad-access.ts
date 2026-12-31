import { z } from "zod";
import { auditAdLinks, type AdLink } from "@/lib/meta/ad-links";
import { metaIdPattern } from "@/lib/meta/events";
export type ReadConfig = { account: string; token: string; version: string };

// Never forward Graph messages, URLs or trace data into the report.
export async function checkAdResponse(response: Response, fallback: string) {
  if (response.ok) return;
  const body = await response.json().catch(() => null);
  if (body?.error?.code === 200 && body.error.error_subcode === 5258005) throw Error("ad_blocked");
  if (response.status === 429 || response.status >= 500) throw Error("ad_request");
  throw Error(fallback);
}

function reader(config: ReadConfig, fetcher: typeof fetch, timeout: number) {
  const { account, version, token } = config;
  if (!/^\d{1,30}$/.test(account) || !/^v\d+\.\d+$/.test(version) || !token.trim())
    throw Error("ad_grant");
  const signal = AbortSignal.timeout(timeout);
  return async (scope: "me" | "me/permissions" | "ads", params: Record<string, string> = {}) => {
    const target = new URL(
      "https://graph.facebook.com/" +
        version +
        "/" +
        (scope === "ads" ? "act_" + account + "/ads" : scope),
    );
    target.search = new URLSearchParams(params).toString();
    const response = await fetcher(target.toString(), {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: { Authorization: "Bearer " + token },
    });
    await checkAdResponse(response, scope === "ads" ? "ad_request" : "ad_grant");
    return response.json();
  };
}

// A reader should never silently reuse a general management or CAPI token.
export async function checkAdGrant(
  config: ReadConfig,
  systemUser?: string,
  fetcher: typeof fetch = fetch,
) {
  const read = reader(config, fetcher, 8000);
  const r = await read("me/permissions");
  const permissions = z
    .object({
      data: z.array(z.object({ permission: z.string(), status: z.string() })),
      paging: z.object({ next: z.string().optional() }).optional(),
    })
    .safeParse(r);
  if (!permissions.success || permissions.data.paging?.next) throw Error("ad_grant");
  const granted = permissions.data.data
    .filter((p) => p.status === "granted")
    .map((p) => p.permission);
  if (
    !granted.includes("ads_read") ||
    granted.some((p) => !["ads_read", "public_profile"].includes(p))
  )
    throw Error("ad_grant");
  if (systemUser) {
    const identity = await read("me", { fields: "id" });
    if (identity?.id !== systemUser) throw Error("ad_grant");
  }
}

const cta = z.object({ value: z.object({ link: z.string().nullish() }).nullish() }).nullish();
const link = z.object({ link: z.string().nullish(), call_to_action: cta });
const story = link.extend({ child_attachments: z.array(link).nullish() });
const creative = z.object({
  url_tags: z.string().nullish(),
  call_to_action: cta,
  link_url: z.string().nullish(),
  object_url: z.string().nullish(),
  object_story_spec: z
    .object({
      link_data: story.nullish(),
      video_data: story.nullish(),
      template_data: story.nullish(),
    })
    .nullish(),
  asset_feed_spec: z
    .object({ link_urls: z.array(z.object({ website_url: z.string().nullish() })).nullish() })
    .nullish(),
});
const page = z.object({
  data: z
    .array(
      z.object({
        id: z.string(),
        account_id: z.string(),
        effective_status: z.string().optional(),
        creative: z.unknown(),
      }),
    )
    .max(100),
  paging: z
    .object({
      next: z.string().optional(),
      cursors: z.object({ after: z.string().optional() }).optional(),
    })
    .optional(),
});
function audit(id: string, raw: unknown): AdLink {
  const item = creative.safeParse(raw);
  if (!item.success) return { id, destinations: 0, status: "unknown", missing: [] };
  const c = item.data,
    s = c.object_story_spec;
  const urls = [
    c.link_url,
    c.object_url,
    c.call_to_action?.value?.link,
    ...(c.asset_feed_spec?.link_urls ?? []).map((l) => l.website_url),
  ];
  for (const node of [s?.link_data, s?.video_data, s?.template_data]) {
    if (!node) continue;
    for (const v of [node, ...(node.child_attachments ?? [])])
      urls.push(v.link, v.call_to_action?.value?.link);
  }
  return auditAdLinks(
    id,
    c.url_tags ?? "",
    urls.filter((v): v is string => !!v),
  );
}

export async function fetchCreativeLinks(
  config: ReadConfig,
  ids: string[],
  fetcher: typeof fetch = fetch,
): Promise<AdLink[]> {
  if (
    ids.length > 2000 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !metaIdPattern.test(id))
  )
    throw Error("invalid_ad");
  const read = reader(config, fetcher, 12000),
    result = new Map<string, AdLink>();
  async function readBatch(batch: string[], archived: boolean) {
    const collected = new Map<string, AdLink>();
    const filters = [{ field: "ad.id", operator: "IN", value: batch }];
    if (archived) filters.push({ field: "effective_status", operator: "IN", value: ["ARCHIVED"] });
    const params: Record<string, string> = {
      fields:
        "id,account_id,effective_status,creative{url_tags,link_url,object_url,call_to_action,object_story_spec,asset_feed_spec}",
      filtering: JSON.stringify(filters),
      limit: "100",
    };
    const cursors = new Set<string>();
    for (;;) {
      const p = page.parse(await read("ads", params));
      for (const row of p.data) {
        const isArchived = row.effective_status === "ARCHIVED";
        if (
          row.account_id !== config.account ||
          !batch.includes(row.id) ||
          collected.has(row.id) ||
          (archived && !isArchived)
        )
          throw Error("foreign_ad");
        const item = audit(row.id, row.creative);
        if (isArchived) item.archived = true;
        collected.set(row.id, item);
      }
      if (!p.paging?.next) break;
      const after = p.paging.cursors?.after;
      if (!after || cursors.has(after) || cursors.size >= 3) throw Error("pagination");
      cursors.add(after);
      params.after = after;
    }
    return collected;
  }
  // Finish ordinary lookups first. A failed archive page cannot replace known results.
  for (let start = 0; start < ids.length; start += 100) {
    for (const [id, item] of await readBatch(ids.slice(start, start + 100), false))
      result.set(id, item);
  }
  const missing = ids.filter((id) => !result.has(id));
  for (let start = 0; start < missing.length; start += 100) {
    const archived = await readBatch(missing.slice(start, start + 100), true).catch(() => null);
    if (!archived) break;
    for (const [id, item] of archived) result.set(id, item);
  }
  return ids.map((id) => result.get(id) ?? { id, destinations: 0, missing: [], status: "absent" });
}
