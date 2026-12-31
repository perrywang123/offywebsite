import { readEventQuality } from "./quality";
import { readComparison } from "./comparison";
import { z } from "zod";
import { env } from "@/lib/env";
import { metaConfig } from "./config";
import { readRemoteSender } from "./sender";
import { evidenceFilterSchema } from "./filters";
import { evidenceOverview, traceEvidence } from "./evidence";
import { listMetaEvents } from "./store";
import { getMetaDb } from "./runtime";
import { shopifyAdminConfigured } from "../kol/shopify";
import { readRetention } from "./retention";
import { readMetaAnalytics } from "./analytics";
import { orderReconciliationFilter, readMetaOrderEvidence } from "./reconciliation";
/** Caller has already required ingress + authenticated admin. Never mutate on GET. */
export async function metaAdminGet(request: Request, path: string[]) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const db = getMetaDb(),
    now = Date.now();
  const headers = { "Cache-Control": "no-store, private", "X-Robots-Tag": "noindex, nofollow" };
  if (path.length === 2 && path[1] === "quality") {
    if (request.headers.get("x-offy-report") !== "quality" || Object.keys(query).length)
      return Response.json({ error: "report_required" }, { status: 400, headers });
    const rows = await readEventQuality({
      account: env.META_AD_ACCOUNT_ID?.trim() ?? "",
      version: env.META_GRAPH_API_VERSION,
      token: env.META_ADS_READ_TOKEN?.trim() ?? "",
      systemUser: env.META_AD_SYSTEM_USER_ID?.trim(),
      pixel: env.META_PIXEL_ID,
    });
    return Response.json({ rows, at: Date.now() }, { headers });
  }
  if (path.length === 2 && path[1] === "comparison") {
    if (request.headers.get("x-offy-report") !== "comparison")
      return Response.json({ error: "report_required" }, { status: 400, headers });
    const range = evidenceFilterSchema
      .pick({ from: true, to: true })
      .required()
      .strict()
      .parse(query);
    return Response.json(await readComparison(db, range, now), { headers });
  }
  if (path.length === 2 && path[1] === "orders")
    return Response.json(
      await readMetaOrderEvidence(db, orderReconciliationFilter.parse(query), now),
      { headers },
    );
  const filter = evidenceFilterSchema.parse(query);
  const scope = readMetaAnalytics(db, filter, now);
  const visitors = filter.stage ? scope.stageVisitors[filter.stage] : undefined;
  if (path.length === 3 && path[1] === "trace") {
    const trace = traceEvidence(db, z.string().uuid().parse(path[2]), filter, now, visitors);
    return Response.json(trace ?? { error: "trace_unavailable" }, {
      status: trace ? 200 : 404,
      headers,
    });
  }
  if (path.length !== 1) return Response.json({ error: "not_found" }, { status: 404, headers });
  const config = metaConfig();
  const sender = readRemoteSender(db, now);
  return Response.json(
    {
      ...listMetaEvents(db, filter, now, visitors),
      overview: evidenceOverview(
        db,
        { ...filter, name: undefined, status: undefined, stage: undefined },
        now,
      ),
      analytics: scope.analytics,
      retention: readRetention(db, filter, now),
      config: {
        enabled: config.enabled,
        pixelId: config.pixelId,
        capi: sender ? null : config.capi,
        sender,
        catalogCount: Object.keys(config.catalogIds).length,
        testMode: !!env.META_CAPI_TEST_EVENT_CODE,
        simulation: !!env.META_TEST_ORIGIN,
        checkoutOwner: "shopify",
        ordersConfigured: shopifyAdminConfigured(),
        siteUrl: new URL(env.SITE_URL).origin,
      },
    },
    { headers },
  );
}
