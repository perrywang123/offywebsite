import { and, count, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { env } from "@/lib/env";
import {
  internalMetaSource,
  paidClicksSchema,
  type PaidClicks,
  type MetaSource,
} from "@/lib/meta/events";
import {
  checkoutEvidence,
  type Diagnostic,
  type AdsReport,
  type Interval,
  type ProofOrder,
} from "@/lib/meta/comparison";
import { metaEvents, metaOrderEvidence, metaOrderSync } from "../db/schema";
import type { Db } from "../kol/db";
import { adminRequest, shopifyAdminConfigured } from "../kol/shopify";
import { minor } from "../kol/money";
import { evidenceFilterSchema, labelledTest } from "./filters";
import { sourceOf, visitSchema } from "./paid-visit";
import { readRetention } from "./retention";
import { checkAdGrant, fetchCreativeLinks, type ReadConfig } from "./ad-access";
import type { AdLink } from "@/lib/meta/ad-links";
import { fetchInsights } from "./insights";
import { verifyCheckoutReference } from "./reference";
import { diagnosticKey } from "../checkout-diagnostics/crypto";

const day = 86400000;
const dates = evidenceFilterSchema.pick({ from: true, to: true }).required().strict();
export function comparisonPeriod(input: unknown, now: number) {
  const period = dates.parse(input);
  const start = Date.parse(period.from + "T00:00:00+08:00");
  const until = Date.parse(period.to + "T00:00:00+08:00");
  if (start > until || until > now || start < now - 30 * day) throw Error("invalid_report_period");
  return { ...period, start, end: Math.min(until + day, now + 1) };
}
type Period = ReturnType<typeof comparisonPeriod>;
const visit = visitSchema.nullable();
const money = z.object({
  presentmentMoney: z.object({ amount: z.string(), currencyCode: z.string() }),
});
const order = z.object({
  id: z.string().regex(/^gid:\/\/shopify\/Order\/\d+$/),
  name: z.string().min(1).max(100),
  createdAt: z.iso.datetime({ offset: true }),
  test: z.boolean(),
  cancelledAt: z.string().nullable(),
  displayFinancialStatus: z.string().nullable(),
  totalReceivedSet: money,
  totalRefundedSet: money,
  customAttributes: z.array(z.object({ key: z.string() })),
  app: z.object({ name: z.string() }).nullish(),
  customerJourneySummary: z
    .object({ ready: z.boolean(), firstVisit: visit, lastVisit: visit })
    .nullable(),
});
const response = z.object({
  orders: z.object({
    nodes: z.array(order).max(50),
    pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
  }),
});
const fields = "occurredAt landingPage utmParameters { source medium content }";
const query = `query OffyAdComparison($query:String!,$after:String) {
 orders(first:50,sortKey:CREATED_AT,query:$query,after:$after) {
 nodes { id name createdAt test cancelledAt displayFinancialStatus app { name } customAttributes { key }
 totalReceivedSet {presentmentMoney{amount currencyCode}} totalRefundedSet {presentmentMoney{amount currencyCode}}
 customerJourneySummary { ready firstVisit { ${fields} } lastVisit { ${fields} } } }
 pageInfo {hasNextPage endCursor} }
}`;
type ReadShop = (
  query: string,
  variables: Record<string, unknown>,
  fetchImpl: typeof fetch,
) => Promise<unknown>;
function reduceShopOrder(o: z.infer<typeof order>) {
  if (
    o.test ||
    o.cancelledAt ||
    !["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(o.displayFinancialStatus ?? "")
  )
    return;
  const { amount, currencyCode: currency } = o.totalReceivedSet.presentmentMoney;
  const refunded = o.totalRefundedSet.presentmentMoney;
  if (currency !== refunded.currencyCode) throw Error("currency_mismatch");
  const paid = minor(amount, currency);
  if (!paid) return;
  const journey = o.customerJourneySummary;
  const reduceVisit = (v: z.infer<typeof visit> | undefined) =>
    journey?.ready && v && Date.parse(v.occurredAt) <= Date.parse(o.createdAt) ? sourceOf(v) : null;
  const first = reduceVisit(journey?.firstVisit),
    last = reduceVisit(journey?.lastVisit);
  const visits = [first, last].filter((v) => v !== null);
  if (visits.some((v) => v.internal)) return;
  const ids = new Set(visits.flatMap((v) => (v.id ? [v.id] : [])));
  const conflict = visits.some((v) => v.conflict) || ids.size > 1;
  return {
    number: o.name,
    createdAt: Date.parse(o.createdAt),
    channel:
      o.app?.name === "Headless"
        ? ("Headless" as const)
        : o.app?.name === "Shop"
          ? ("Shop" as const)
          : ("其他" as const),
    returnMarker: o.customAttributes.some((a) => a.key === "return_url"),
    duplicate: o.customAttributes.filter((a) => a.key === "offy_checkout_ref").length > 1,
    shopifyFirst: first?.id ?? null,
    shopifyLast: last?.id ?? null,
    currency,
    paid,
    refunded: minor(refunded.amount, currency),
    pending: !!journey && !journey.ready,
    hasRef: o.customAttributes.some((a) => a.key === "offy_checkout_ref"),
    shopify: conflict ? null : ([...ids][0] ?? null),
    conflict,
    click: visits.some((v) => v.click),
  };
}
export async function readShopOrders(p: Period, read: ReadShop) {
  const deadline = AbortSignal.timeout(19000);
  const bounded: typeof fetch = (url, init) =>
    fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.any([deadline, ...(init?.signal ? [init.signal] : [])]),
    });
  // Unquoted colons in timestamps can change how Shopify parses the date filter.
  const filter = `created_at:>='${new Date(p.start).toISOString()}' created_at:<'${new Date(p.end).toISOString()}'`;
  const seen = new Set<string>(),
    cursors = new Set<string>();
  const rows = new Map<string, NonNullable<ReturnType<typeof reduceShopOrder>>>();
  let after: string | null = null;
  for (let i = 0; i < 20; i++) {
    const page: z.infer<typeof response>["orders"] = response.parse(
      await read(query, { query: filter, after }, bounded),
    ).orders;
    for (const node of page.nodes) {
      const at = Date.parse(node.createdAt);
      if (at < p.start || at >= p.end || seen.has(node.id)) throw Error("incomplete_orders");
      seen.add(node.id);
      const reduced = reduceShopOrder(node);
      if (reduced) rows.set(node.id, reduced);
    }
    if (!page.pageInfo.hasNextPage) return rows;
    after = page.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw Error("incomplete_orders");
    cursors.add(after);
  }
  throw Error("too_many_orders");
}
function readTouches(json: string | null) {
  try {
    const value = JSON.parse(json ?? "{}")?.paidClicks;
    // Missing history is expected on older records. Malformed history cannot prove a click.
    if (value === undefined) return undefined;
    return paidClicksSchema.safeParse(value).data ?? null;
  } catch {
    return null;
  }
}
// The local sync verifies offy_checkout_ref before storing an order. Never sign
// or reconstruct a missing reference in this read-only report.
function joinOrders(db: Db, rows: Awaited<ReturnType<typeof readShopOrders>>, now: number) {
  const other = alias(metaOrderEvidence, "other_order");
  const local = db
    .select({
      id: metaOrderEvidence.orderId,
      test: metaOrderEvidence.test,
      reused: sql<number>`exists(select 1 from ${metaOrderEvidence} as other_order where ${other.attemptId} = ${metaOrderEvidence.attemptId} and ${other.orderId} <> ${metaOrderEvidence.orderId})`,
      source: metaEvents.sourceJson,
      click: metaEvents.hasFbc,
      data: metaEvents.dataJson,
      eventAt: metaEvents.createdAt,
    })
    .from(metaOrderEvidence)
    .leftJoin(
      metaEvents,
      and(
        eq(metaEvents.attemptId, metaOrderEvidence.attemptId),
        gte(metaEvents.createdAt, now - 30 * day),
        lt(metaEvents.createdAt, now + 1),
        inArray(metaEvents.name, ["CheckoutReady", "InitiateCheckout"]),
      ),
    )
    .where(
      and(
        sql`${metaOrderEvidence.orderId} in (select value from json_each(${JSON.stringify([...rows.keys()])}))`,
        gte(metaOrderEvidence.createdAt, now - 30 * day),
      ),
    )
    .all();
  return reconcileObservations(rows, local);
}

// Only pre-verified checkout observations qualify. Never accept browser-provided links.
export function reconcileObservations(
  rows: Awaited<ReturnType<typeof readShopOrders>>,
  local: {
    id: string;
    test: boolean;
    reused: number;
    source: string | null;
    click: boolean | null;
    data: string | null;
    eventAt: number | null;
  }[],
) {
  const proofs = new Map<
    string,
    {
      ids: Set<string>;
      test: boolean;
      conflict: boolean;
      click: boolean;
      checkoutClick: boolean;
      diagnostics: Set<Diagnostic>;
      paidClicks?: PaidClicks;
    }
  >();
  const reusedAttempts = new Set<string>();
  const missingEvent = new Set<string>();
  for (const row of local) {
    if (!rows.has(row.id)) continue;
    if (row.reused) reusedAttempts.add(row.id);
    if (row.source === null || row.eventAt === null) {
      missingEvent.add(row.id);
      continue;
    }
    const s = JSON.parse(row.source) as MetaSource;
    const tag = checkoutEvidence(s, !!row.click);
    const proof = proofs.get(row.id) ?? {
      ids: new Set<string>(),
      test: false,
      conflict: false,
      click: false,
      checkoutClick: false,
      diagnostics: new Set<Diagnostic>(),
    };
    if (tag.id) proof.ids.add(tag.id);
    for (const key of tag.diagnostics) proof.diagnostics.add(key);
    proof.test ||= row.test || internalMetaSource(s);
    proof.conflict ||= tag.conflict || proof.ids.size > 1;
    proof.click ||= !!row.click;
    const touches = readTouches(row.data);
    const plausible =
      touches === undefined ||
      (touches !== null &&
        touches.last.at <= row.eventAt &&
        touches.first.at >= row.eventAt - 30 * day);
    const paired = tag.paired && plausible && row.eventAt <= rows.get(row.id)!.createdAt;
    proof.checkoutClick ||= paired;
    // Only a paired observation supplies a click time. An explicit ambiguity always vetoes.
    if (touches && (paired || touches.ambiguous)) {
      if (proof.paidClicks && JSON.stringify(proof.paidClicks) !== JSON.stringify(touches))
        proof.conflict = true;
      proof.paidClicks = touches;
    }
    proofs.set(row.id, proof);
  }
  const orders: ProofOrder[] = [];
  const gaps = new Map<string, ProofOrder>();
  for (const [id, { duplicate, ...o }] of rows) {
    if (proofs.get(id)?.test) continue;
    const notUnique = duplicate || reusedAttempts.has(id);
    const proof = o.hasRef && !notUnique ? proofs.get(id) : undefined;
    const summary: ProofOrder = {
      ...o,
      offy: proof && !proof.conflict ? ([...proof.ids][0] ?? null) : null,
      linked: !!proof,
      linkState: !o.hasRef
        ? "noRef"
        : notUnique
          ? "duplicate"
          : proof
            ? "verified"
            : missingEvent.has(id)
              ? "noEvent"
              : "unverified",
      paidClicks: proof?.paidClicks,
      click: o.click || !!proof?.click,
      checkoutClick: !!proof?.checkoutClick,
      diagnostics: [...(proof?.diagnostics ?? [])],
      conflict: o.conflict || !!proof?.conflict,
    };
    orders.push(summary);
    if (summary.linkState === "unverified") gaps.set(id, summary);
  }
  return { orders, gaps };
}

type Verify = (ref: string) => string | undefined;
const supplement = z.object({
  nodes: z
    .array(
      z
        .object({
          id: z.string(),
          customAttributes: z
            .array(z.object({ key: z.string(), value: z.string().nullable() }))
            .max(250),
        })
        .nullable(),
    )
    .max(25),
});

// At most one extra read for unresolved references. No raw data leaves this
// function. Even a valid signature may explain a gap but cannot credit a sale.
async function inspectGaps(
  db: Db,
  gaps: Map<string, ProofOrder>,
  read: ReadShop,
  verify: Verify,
  now: number,
) {
  if (!gaps.size) return;
  const ids = [...gaps.keys()].slice(0, 25);
  const signal = AbortSignal.timeout(5000);
  try {
    const { nodes } = supplement.parse(
      await read(
        "query OffyMissingReferences($ids:[ID!]!){nodes(ids:$ids){... on Order {id customAttributes{key value}}}}",
        { ids },
        (url, init) =>
          fetch(url, {
            ...init,
            signal: AbortSignal.any([signal, ...(init?.signal ? [init.signal] : [])]),
            cache: "no-store",
          }),
      ),
    );
    if (nodes.length !== ids.length || nodes.some((n, i) => n && n.id !== ids[i])) return;
    for (const node of nodes) {
      if (!node) continue;
      const refs = node.customAttributes.filter((a) => a.key === "offy_checkout_ref");
      if (refs.length !== 1 || !refs[0].value) continue;
      const order = gaps.get(node.id)!;
      const attempt = verify(refs[0].value);
      if (!attempt) {
        order.linkState = "invalidRef";
        continue;
      }
      const event = db
        .select({ at: metaEvents.createdAt })
        .from(metaEvents)
        .where(
          and(
            eq(metaEvents.attemptId, attempt),
            gte(metaEvents.createdAt, now - 30 * day),
            lt(metaEvents.createdAt, now + 1),
            inArray(metaEvents.name, ["CheckoutReady", "InitiateCheckout"]),
          ),
        )
        .limit(1)
        .get();
      order.linkState = event ? "notSynced" : "noEvent";
    }
  } catch {
    // Optional diagnostics may fail independently of the confirmed order list.
  }
}
type Inputs = {
  verify?: Verify;
  shop: ReadShop | null;
  ads: ((period: Interval) => Promise<AdsReport>) | null;
  links?: (ids: string[]) => Promise<AdLink[]>;
};

export function adReaders(config?: ReadConfig, systemUser?: string) {
  if (!config) return { ads: null };
  return {
    ads: async (period: Interval) => {
      await checkAdGrant(config, systemUser);
      return fetchInsights(period, config);
    },
    links: (ids: string[]) => fetchCreativeLinks(config, ids),
  };
}

export async function readAdvertising(p: Interval, inputs: Pick<Inputs, "ads" | "links">) {
  let adState = "unconfigured",
    linkState = "unconfigured";
  let ads: AdsReport | null = null,
    links: AdLink[] | null = null;
  if (inputs.ads) {
    try {
      ads = await inputs.ads(p);
      adState = "ready";
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      if (code === "ad_blocked") adState = "blocked";
      else if (code === "ad_grant") adState = "permission";
      else if (code === "account_timezone") adState = "timezone";
      else adState = "unavailable";
      linkState = adState === "blocked" ? "blocked" : "unavailable";
    }
  }
  if (ads && inputs.links) {
    try {
      links = ads.ads.length ? await inputs.links(ads.ads.map((a) => a.id)) : [];
      linkState = links.some((l) => l.status === "absent" || l.status === "unknown")
        ? "partial"
        : "ready";
    } catch (e) {
      linkState = e instanceof Error && e.message === "ad_blocked" ? "blocked" : "unavailable";
    }
  }
  return { ads, adState, links, linkState };
}
function configured(): Inputs {
  const account = env.META_AD_ACCOUNT_ID?.trim(),
    token = env.META_ADS_READ_TOKEN?.trim();
  return {
    shop: shopifyAdminConfigured() ? adminRequest : null,
    verify: (ref) => verifyCheckoutReference(ref, diagnosticKey({ readOnly: true })),
    ...adReaders(
      account && token ? { account, token, version: env.META_GRAPH_API_VERSION } : undefined,
      env.META_AD_SYSTEM_USER_ID?.trim(),
    ),
  };
}
export async function readComparison(
  db: Db,
  range: Interval,
  now: number,
  inputs: Inputs = configured(),
) {
  const p = comparisonPeriod(range, now);
  const [shop, meta] = await Promise.allSettled([
    inputs.shop ? readShopOrders(p, inputs.shop) : null,
    readAdvertising(p, inputs),
  ]);
  const joined = shop.status === "fulfilled" && shop.value ? joinOrders(db, shop.value, now) : null;
  if (joined && inputs.verify && inputs.shop)
    await inspectGaps(db, joined.gaps, inputs.shop, inputs.verify, now);
  const orders = joined?.orders ?? null;
  const events = { PageView: 0, ViewContent: 0, AddToCart: 0, CheckoutReady: 0 };
  const counts = db
    .select({ name: metaEvents.name, n: count() })
    .from(metaEvents)
    .where(
      and(
        gte(metaEvents.createdAt, p.start),
        lt(metaEvents.createdAt, p.end),
        sql`not ${labelledTest}`,
      ),
    )
    .groupBy(metaEvents.name)
    .all();
  for (const row of counts)
    if (Object.hasOwn(events, row.name)) events[row.name as keyof typeof events] = row.n;
  const sync = db
    .select({
      at: metaOrderSync.lastSuccess,
      cursor: metaOrderSync.cursor,
      error: metaOrderSync.lastError,
    })
    .from(metaOrderSync)
    .get();
  return {
    events,
    partial: readRetention(db, p, now).partial,
    orders,
    shopState: !inputs.shop ? "unconfigured" : orders ? "ready" : "unavailable",
    ...(meta.status === "fulfilled"
      ? meta.value
      : { ads: null, adState: "unavailable", links: null, linkState: "unavailable" }),
    at: now,
    lastSync: sync?.at ?? null,
    syncIncomplete: !sync?.at || !!sync.cursor || !!sync.error,
  };
}
export type ComparisonData = Awaited<ReturnType<typeof readComparison>> & {
  // A local client may only have the production reconciliation projection, without raw events.
  offyState?: "unavailable" | "projection";
};
