// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import type { MetaSource, PaidClicks } from "@/lib/meta/events";
import { compareOrders } from "@/lib/meta/comparison";
import { testDb } from "../kol/test-db";
import { metaEvents, metaOrderEvidence } from "../db/schema";
import { readAdvertising, readComparison, comparisonPeriod, readShopOrders } from "./comparison";
import { fetchInsights } from "./insights";
const now = Date.parse("2026-12-28T01:00:00Z");
const dates = { from: "2026-12-21", to: "2026-12-27" };
const id = "120257887844680211";
const money = { presentmentMoney: { amount: "51.99", currencyCode: "USD" } };
const order = {
  id: "gid://shopify/Order/123",
  name: "#101",
  displayFinancialStatus: "PAID",
  cancelledAt: null,
  test: false,
  createdAt: "2026-12-23T01:00:00Z",
  totalReceivedSet: money,
  totalRefundedSet: { presentmentMoney: { amount: "1", currencyCode: "USD" } },
  customAttributes: [{ key: "offy_checkout_ref", value: "private" }],
  customerJourneySummary: {
    ready: true,
    firstVisit: null,
    lastVisit: {
      occurredAt: "2026-12-22T03:00:00Z",
      landingPage:
        "https://isoffy.com/?utm_source=meta&utm_medium=paid&ad_id=" + id + "&fbclid=SECRET",
      utmParameters: null,
    },
  },
};
const page = (nodes: unknown[], next: string | null = null) => ({
  orders: { nodes, pageInfo: { hasNextPage: !!next, endCursor: next } },
});
const config = { account: "222", token: "test-only", version: "v26.0" };
const metaRow = {
  ad_id: id,
  ad_name: "Dress",
  date_start: dates.from,
  date_stop: dates.to,
  spend: "13.00",
  impressions: "80",
  inline_link_clicks: "5",
  actions: [
    { action_type: "purchase", value: "9" },
    { action_type: "offsite_conversion.fb_pixel_purchase", value: "8" },
  ],
  attribution_setting: "7d_click",
};
const account = { id: "act_222", currency: "USD", timezone_name: "Asia/Shanghai" };
describe("read-only comparison", () => {
  it("uses Shanghai inclusive dates, blocks stale, malformed, future and reversed inputs", () => {
    const period = comparisonPeriod(dates, now);
    expect(new Date(period.start).toISOString()).toBe("2026-12-20T16:00:00.000Z");
    expect(new Date(period.end).toISOString()).toBe("2026-12-27T16:00:00.000Z");
    for (const from of ["2026-10-01", "2026-12-28", "2026-12-42"])
      expect(() => comparisonPeriod({ ...dates, from }, now)).toThrow();
    expect(() => comparisonPeriod({ ...dates, to: "2026-12-29" }, now)).toThrow();
  });
  it("quotes the exact Shanghai interval on every page and rejects out-of-range orders", async () => {
    const p = comparisonPeriod(dates, now);
    const read = vi
      .fn()
      .mockResolvedValueOnce(
        page([{ ...order, createdAt: new Date(p.start).toISOString() }], "next"),
      )
      .mockResolvedValueOnce(page([]));
    expect((await readShopOrders(p, read)).size).toBe(1);
    const query = "created_at:>='2026-12-20T16:00:00.000Z' created_at:<'2026-12-27T16:00:00.000Z'";
    expect(read.mock.calls.map((call) => call[1])).toEqual([
      { query, after: null },
      { query, after: "next" },
    ]);
    for (const at of [p.start - 1, p.end]) {
      const bad = vi
        .fn()
        .mockResolvedValue(page([{ ...order, createdAt: new Date(at).toISOString() }]));
      await expect(readShopOrders(p, bad)).rejects.toThrow("incomplete_orders");
    }
  });
  it("independently reads Shopify without writing, limits to eligible orders and joins previously verified evidence", async () => {
    const db = testDb(),
      at = Date.parse(order.createdAt) - 1000;
    db.insert(metaEvents)
      .values({
        id: "local",
        visitorHash: "private",
        name: "CheckoutReady",
        attemptId: "attempt",
        createdAt: at,
        pagePath: "/",
        sourceJson: JSON.stringify({ utm_source: "ig", utm_medium: "paid", utm_content: id }),
        dataJson: "{}",
        hasFbc: true,
        hasFbp: false,
        pixelAttempted: false,
        status: "observed",
        dueAt: 0,
      })
      .run();
    db.insert(metaOrderEvidence)
      .values({
        orderId: order.id,
        orderName: order.name,
        attemptId: "attempt",
        createdAt: at,
        updatedAt: at,
        checkedAt: now,
        financialStatus: "PAID",
        test: false,
        canceled: false,
        currency: "USD",
        totalMinor: 5199,
        refundedMinor: 100,
        currentMinor: 5099,
      })
      .run();
    const read = vi
      .fn()
      .mockResolvedValueOnce(page([order, { ...order, id: order.id + "2", test: true }], "cursor"))
      .mockResolvedValueOnce(
        page([
          { ...order, id: order.id + "3", cancelledAt: order.createdAt },
          { ...order, id: order.id + "4", displayFinancialStatus: "PENDING" },
          {
            ...order,
            id: order.id + "5",
            name: "#102",
            customAttributes: [],
            customerJourneySummary: null,
          },
        ]),
      );
    const baseline = db.$client.prepare("select total_changes()").pluck().get();
    const result = await readComparison(db, dates, now, { shop: read, ads: null });
    expect(result.orders).toHaveLength(2);
    expect(result.orders?.[0]).toMatchObject({
      offy: id,
      shopify: id,
      linked: true,
      paid: 5199,
      refunded: 100,
    });
    expect(result.orders?.[1]).toMatchObject({ offy: null, linked: false, hasRef: false });
    expect(result.events.CheckoutReady).toBe(1);
    expect(JSON.stringify(result)).not.toMatch(/SECRET|private|gid:\/\/|attempt|landingPage/);
    expect(read.mock.calls[0][0]).toMatch(/^query /);
    expect(read.mock.calls[0][0]).not.toMatch(
      /mutation|email|phone|customAttributes\s*\{[^}]*value/,
    );
    expect(db.$client.prepare("select total_changes()").pluck().get()).toBe(baseline);
    const checkAgain = async (n = order) =>
      (await readComparison(db, dates, now, { shop: async () => page([n]), ads: null }))
        .orders?.[0];
    const first = { id, at: at - 10000 };
    db.update(metaEvents)
      .set({ dataJson: JSON.stringify({ paidClicks: { first, last: first } }) })
      .run();
    expect(await checkAgain()).toMatchObject({
      linked: true,
      linkState: "verified",
      paidClicks: { first, last: first },
    });
    expect(
      await checkAgain({
        ...order,
        customAttributes: [...order.customAttributes, ...order.customAttributes],
      }),
    ).toMatchObject({ linked: false, linkState: "duplicate", offy: null });
    db.update(metaEvents).set({ dataJson: "incomplete" }).run();
    expect(await checkAgain()).toMatchObject({
      linked: true,
      linkState: "verified",
      paidClicks: undefined,
    });
    // A signed checkout reference shared by two orders does not identify a unique purchase.
    const original = db.select().from(metaOrderEvidence).get()!;
    db.insert(metaOrderEvidence)
      .values({ ...original, orderId: original.orderId + "55", orderName: "#999" })
      .run();
    expect(await checkAgain()).toMatchObject({ linked: false, linkState: "duplicate", offy: null });
    db.delete(metaOrderEvidence).run();
    db.insert(metaOrderEvidence).values(original).run();
    db.delete(metaEvents).run();
    expect(await checkAgain()).toMatchObject({ linked: false, linkState: "noEvent", offy: null });
  });
  it("does not report a truncated, repeated or failed input as zero orders", async () => {
    const bad = vi.fn().mockResolvedValue(page([order], "same"));
    await expect(readShopOrders(comparisonPeriod(dates, now), bad)).rejects.toThrow();
    const r = await readComparison(testDb(), dates, now, {
      shop: vi.fn().mockRejectedValue(Error("private")),
      ads: null,
    });
    expect(r.orders).toBeNull();
    expect(r.shopState).toBe("unavailable");
    expect(r.adState).toBe("unconfigured");
  });
  it("only calls the specified Meta account via GET and ignores aggregate purchase aliases", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(account))
      .mockResolvedValueOnce(
        Response.json({
          data: [metaRow],
          paging: { next: "https://evil.invalid/", cursors: { after: "c1" } },
        }),
      )
      .mockResolvedValueOnce(Response.json({ data: [{ ...metaRow, ad_id: "444" }] }));
    const r = await fetchInsights(dates, config, fetcher);
    expect(r.ads.map((x) => x.purchases)).toEqual([8, 8]);
    for (const [u, init] of fetcher.mock.calls) {
      const url = new URL(u);
      expect(url.origin).toBe("https://graph.facebook.com");
      expect(url.pathname).toMatch(/^\/v26.0\/act_222(\/insights)?$/);
      expect(url.search).not.toContain(config.token);
      expect(init.method).toBe("GET");
      expect(init.redirect).toBe("error");
    }
    expect(new URL(fetcher.mock.calls[2][0]).searchParams.get("after")).toBe("c1");
  });
  it("refuses timezone drift and never accepts an unfinished page of Meta data", async () => {
    for (const fetcher of [
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ ...account, timezone_name: "America/New_York" })),
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(account))
        .mockResolvedValueOnce(Response.json({ data: [metaRow], paging: { next: "next" } })),
    ])
      await expect(fetchInsights(dates, config, fetcher)).rejects.toThrow();
  });
});

it("keeps the ad set window and requests a separate click-only metric, never a combined total", async () => {
  const only = {
    ...metaRow,
    actions: [
      { action_type: "offsite_conversion.fb_pixel_purchase", value: "99", "7d_click": "6" },
    ],
  };
  const read = vi
    .fn()
    .mockResolvedValueOnce(Response.json(account))
    .mockResolvedValueOnce(Response.json({ data: [metaRow] }))
    .mockResolvedValueOnce(Response.json({ data: [only] }));
  const r = await fetchInsights(dates, config, read);
  expect(r.ads[0]).toMatchObject({ purchases: 8, click7: 6 });
  const q = read.mock.calls.slice(1).map(([url]) => new URL(url).searchParams);
  expect(q[0].get("use_unified_attribution_setting")).toBe("true");
  expect(q[1].get("use_unified_attribution_setting")).toBe("false");
  expect(q[1].get("action_attribution_windows")).toBe('["7d_click"]');
  expect(q[1].get("action_report_time")).toBe("conversion");
  for (const bad of [
    { data: [metaRow] },
    { data: [{ ...metaRow, actions: undefined }] },
    { data: [] },
    { data: [only], paging: { next: "invalid" } },
    { data: [{ ...only, ad_id: "123" }] },
  ]) {
    const fail = vi
      .fn()
      .mockResolvedValueOnce(Response.json(account))
      .mockResolvedValueOnce(Response.json({ data: [metaRow] }))
      .mockResolvedValueOnce(Response.json(bad));
    const partial = await fetchInsights(dates, config, fail);
    expect(partial.ads[0].purchases).toBe(8);
    expect(partial.ads[0].click7).toBeUndefined();
  }
});

describe("Meta impressions on zero-spend rows", () => {
  const idle = {
    ...metaRow,
    spend: "0",
    impressions: undefined,
    inline_link_clicks: "0",
    actions: undefined,
  };
  const read = (main: unknown, click = main) =>
    fetchInsights(
      dates,
      config,
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(account))
        .mockResolvedValueOnce(Response.json({ data: [main] }))
        .mockResolvedValueOnce(Response.json({ data: [click] })),
    );

  it("keeps idle ads readable for creative checks without inventing impressions or a click window", async () => {
    const links = vi.fn().mockResolvedValue([]);
    const result = await readAdvertising(dates, { ads: () => read(idle), links });
    expect(result.adState).toBe("ready");
    expect(links).toHaveBeenCalledWith([id]);
    expect(result.ads?.ads[0]).toMatchObject({
      spend: 0,
      impressions: null,
      clicks: 0,
      purchases: 0,
    });
    expect(result.ads?.ads[0].click7).toBeUndefined();
    const counts = compareOrders([], result.ads);
    expect(counts.total?.impressions).toBeNull();
    expect(counts.meta7).toBeNull();
  });

  it("preserves later conversions, the requested breakdown and explicit zero counts", async () => {
    const action_type = "offsite_conversion.fb_pixel_purchase";
    const result = await read(
      { ...idle, spend: "0.00", actions: [{ action_type, value: "2" }] },
      { ...idle, actions: [{ action_type, "7d_click": "1" }] },
    );
    expect(result.ads[0]).toMatchObject({ impressions: null, purchases: 2, click7: 1 });
    expect((await read({ ...idle, impressions: "0" })).ads[0].impressions).toBe(0);
  });

  it("still rejects omitted paid metrics, malformed values and missing spend", async () => {
    for (const patch of [
      { spend: "0.01" },
      { spend: undefined },
      { spend: "" },
      { spend: "0.001" },
      { impressions: null },
      { impressions: "" },
      { impressions: "-1" },
      { impressions: 0 },
      { inline_link_clicks: "invalid" },
    ])
      await expect(read({ ...idle, ...patch })).rejects.toThrow();
  });
});

it("reads sparse click-only actions even when Meta omits the generic total", async () => {
  const purchase = "offsite_conversion.fb_pixel_purchase";
  const run = (main: unknown, actions: unknown[]) =>
    fetchInsights(
      dates,
      config,
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(account))
        .mockResolvedValueOnce(Response.json({ data: [main] }))
        .mockResolvedValueOnce(Response.json({ data: [{ ...metaRow, actions }] })),
    );
  const other = { action_type: "link_click", "7d_click": "40" };
  const breakdown = { action_type: purchase, "7d_click": "3" };
  for (const website of [breakdown, { ...breakdown, value: "0" }]) {
    const r = await run(metaRow, [other, website]);
    expect(r.ads[0]).toMatchObject({ purchases: 8, click7: 3 });
  }
  const missing = await run(metaRow, [other, { action_type: purchase, value: "2" }]);
  expect(missing.ads[0].click7).toBeUndefined();
  await expect(run({ ...metaRow, actions: [breakdown] }, [breakdown])).rejects.toThrow();
});

it("keeps missing checkout evidence separate from marketing and never returns private visit fields", async () => {
  const nodes = [
    { ...order, customAttributes: [], sourceName: "3890849", app: { name: "Shop" } },
    { ...order, id: order.id + "4", name: "#104", app: { name: "Headless" } },
    {
      ...order,
      id: order.id + "5",
      name: "#105",
      customAttributes: [{ key: "return_url" }],
      app: { name: "Headless" },
    },
  ];
  const r = await readComparison(testDb(), dates, now, {
    shop: async () => page(nodes),
    ads: null,
  });
  expect(r.orders?.map((o) => o.linkState)).toEqual(["noRef", "unverified", "noRef"]);
  expect(r.orders?.map((o) => o.channel)).toEqual(["Shop", "Headless", "Headless"]);
  expect(r.orders?.[2].returnMarker).toBe(true);
  expect(JSON.stringify(r)).not.toMatch(/SECRET|private|landingPage|gid:\/\//);
});

it("checks only unresolved unique references, never imports a signed but unobserved order", async () => {
  const db = testDb();
  const { checkoutReference, verifyCheckoutReference } = await import("./reference");
  const key = Buffer.alloc(32, 5),
    attempt = "bccd86b4-1c9a-46f9-b3a3-89af70974321";
  const value = checkoutReference(attempt, key);
  const verify = (s: string) => verifyCheckoutReference(s, key);
  const base = page([order, { ...order, id: order.id + "5", name: "#102", customAttributes: [] }]);
  const supplement = {
    nodes: [
      {
        id: order.id,
        customAttributes: [
          { key: "offy_checkout_ref", value },
          { key: "private", value: "customer" },
        ],
      },
    ],
  };
  const read = vi.fn().mockResolvedValueOnce(base).mockResolvedValueOnce(supplement);
  const before = db.$client.prepare("select total_changes()").pluck().get();
  const data = await readComparison(db, dates, now, { shop: read, ads: null, verify });
  expect(data.orders?.map((o) => o.linkState)).toEqual(["noEvent", "noRef"]);
  expect(data.orders?.[0]?.linked).toBe(false);
  expect(read.mock.calls[1][0]).toMatch(/^query OffyMissingReferences/);
  expect(read.mock.calls[1][1]).toEqual({ ids: [order.id] });
  expect(JSON.stringify(data)).not.toMatch(/customer|private|bccd86b4|gid:|SECRET|v1\./);
  expect(db.$client.prepare("select total_changes()").pluck().get()).toBe(before);
  const bad = vi.fn().mockResolvedValueOnce(base).mockRejectedValueOnce(Error("denied"));
  expect(
    (await readComparison(db, dates, now, { shop: bad, ads: null, verify })).orders?.[0]?.linkState,
  ).toBe("unverified");
  const wrong = vi.fn().mockResolvedValueOnce(base).mockResolvedValueOnce(supplement);
  expect(
    (await readComparison(db, dates, now, { shop: wrong, ads: null, verify: () => undefined }))
      .orders?.[0]?.linkState,
  ).toBe("invalidRef");
});

describe("verified ad evidence", () => {
  const source = {
    utm_source: "facebook-SiteLink",
    utm_medium: "paid",
    ad_id: id,
    utm_content: id,
  };
  type Observation = {
    source: MetaSource;
    marker: boolean;
    after?: boolean;
    paidClicks?: PaidClicks;
  };
  async function compare(observations: Observation[], shopOrder: unknown = order) {
    const db = testDb(),
      at = Date.parse(order.createdAt);
    try {
      db.insert(metaOrderEvidence)
        .values({
          orderId: order.id,
          orderName: order.name,
          attemptId: "attempt",
          createdAt: at,
          updatedAt: at,
          checkedAt: now,
          financialStatus: "PAID",
          test: false,
          canceled: false,
          currency: "USD",
          totalMinor: 5199,
          refundedMinor: 100,
          currentMinor: 5099,
        })
        .run();
      for (const [i, row] of observations.entries()) {
        db.insert(metaEvents)
          .values({
            id: "obs" + i,
            visitorHash: "visitor",
            name: i ? "InitiateCheckout" : "CheckoutReady",
            attemptId: "attempt",
            createdAt: at + (row.after ? 10000 : -1000),
            pagePath: "/",
            sourceJson: JSON.stringify(row.source),
            dataJson: JSON.stringify({ paidClicks: row.paidClicks }),
            hasFbc: row.marker,
            hasFbp: false,
            pixelAttempted: false,
            status: "observed",
            dueAt: 0,
          })
          .run();
      }
      const result = await readComparison(db, dates, now, {
        shop: async () => page([shopOrder]),
        ads: null,
      });
      expect(result.orders).toHaveLength(1);
      return compareOrders(result.orders, {
        currency: "USD",
        website: true,
        ads: [
          {
            id,
            name: "test",
            purchases: 1,
            clicks: 2,
            impressions: 50,
            spend: 100,
            attribution: "7d_click",
          },
        ],
      });
    } finally {
      db.$client.close();
    }
  }
  it("matches a historical SiteLink once and never invents a click time", async () => {
    const row = { source, marker: true };
    const result = await compare([row, row], { ...order, customerJourneySummary: null });
    expect(result).toMatchObject({
      matched: 1,
      confirmed7: 0,
      uncertain7: 1,
      diagnostics: { siteLink: 1 },
      orders: [{ reason: "matched", offy: id, window: "undated", diagnostics: ["siteLink"] }],
    });
    expect(JSON.stringify(result)).not.toMatch(/SECRET|private|visitor|landingPage/);
  });
  it("counts distinct verified orders per diagnostic, excluding non-ad checkouts", async () => {
    const missing = { source: { utm_medium: "paid", utm_content: id }, marker: true };
    const result = await compare([missing, missing]);
    expect(result).toMatchObject({ matched: 0, diagnostics: { missingSource: 1 } });
    expect((await compare([{ source: {}, marker: false }])).orders[0].diagnostics).toEqual([]);
    expect((await compare([{ source: {}, marker: true }])).diagnostics).toMatchObject({
      missingSource: 1,
      missingMedium: 1,
      missingId: 1,
    });
  });
  it("does not borrow a different observation's click time or count a future click as undated", async () => {
    const at = Date.parse(order.createdAt),
      touch = { id, at: at - 60000 },
      future = { id, at: at + 60000 };
    const paidClicks = { first: touch, last: touch };
    expect(await compare([{ source, marker: true, paidClicks }])).toMatchObject({
      matched: 1,
      confirmed7: 1,
    });
    expect(
      (
        await compare([
          { source, marker: true },
          { source: {}, marker: false, paidClicks },
        ])
      ).confirmed7,
    ).toBe(0);
    expect(
      (await compare([{ source, marker: true, paidClicks: { first: future, last: future } }]))
        .matched,
    ).toBe(0);
  });
  it("never borrows Shopify's click or a different observation's marker", async () => {
    for (const utm_source of ["facebook", "facebook-SiteLink"]) {
      const incomplete = { source: { ...source, utm_source }, marker: false };
      for (const rows of [[incomplete], [incomplete, { source: {}, marker: true }]]) {
        expect(await compare(rows)).toMatchObject({ matched: 0, diagnostics: { missingClick: 1 } });
      }
    }
  });
  it("blocks mismatched IDs, new sources without a paid medium, late and repeated signals", async () => {
    for (const s of [
      { ...source, utm_content: "789" },
      { ...source, utm_medium: "organic" },
      { ...source, utm_source: "facebook-SiteLink2" },
      { utm_source: "facebook-SiteLink", utm_medium: "paid", campaign_id: id },
    ]) {
      expect((await compare([{ source: s, marker: true }])).matched).toBe(0);
    }
    expect(
      (
        await compare([
          { source: { ...source, utm_source: "facebook" }, marker: true, after: true },
        ])
      ).matched,
    ).toBe(0);
    const visit = order.customerJourneySummary.lastVisit;
    for (const landingPage of [
      visit.landingPage.replace(id, "777"),
      visit.landingPage + "&ad_id=" + id,
    ]) {
      const changed = {
        ...order,
        customerJourneySummary: {
          ...order.customerJourneySummary,
          lastVisit: { ...visit, landingPage },
        },
      };
      expect((await compare([{ source, marker: true }], changed)).orders[0].reason).toBe(
        "conflict",
      );
    }
  });
});

it("keeps Shopify orders and Insights when creative reading fails", async () => {
  const ads = async () => ({
    currency: "USD",
    website: true,
    ads: [
      {
        id,
        name: "QA",
        purchases: 3,
        spend: 12,
        clicks: 5,
        impressions: 10,
        attribution: "7d_click",
      },
    ],
  });
  const links = vi.fn().mockRejectedValue(new Error("private"));
  const result = await readComparison(testDb(), dates, now, {
    shop: async () => page([order]),
    ads,
    links,
  });
  expect(links).toHaveBeenCalledWith([id]);
  expect(result.linkState).toBe("unavailable");
  expect(result.ads?.ads[0].purchases).toBe(3);
  expect(result.orders?.length).toBe(1);
  expect(JSON.stringify(result)).not.toContain("private");
});

it("reads both Insights views then only their creatives, with no downstream calls on excess scope", async () => {
  const { adReaders, readAdvertising } = await import("./comparison");
  const fetcher = vi.fn();
  const grant = (permission: string) =>
    Response.json({
      data: [
        { permission: "ads_read", status: "granted" },
        { permission, status: "granted" },
      ],
    });
  fetcher
    .mockResolvedValueOnce(grant("ads_management"))
    .mockResolvedValueOnce(grant("public_profile"))
    .mockResolvedValueOnce(Response.json({ id: "25" }))
    .mockResolvedValueOnce(Response.json(account))
    .mockResolvedValueOnce(Response.json({ data: [metaRow] }))
    .mockResolvedValueOnce(
      Response.json({
        data: [
          {
            ...metaRow,
            actions: [
              { action_type: "offsite_conversion.fb_pixel_purchase", value: "6", "7d_click": "6" },
            ],
          },
        ],
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        data: [
          {
            id,
            account_id: "222",
            creative: {
              object_story_spec: { link_data: { link: "https://isoffy.com/?fbclid=secret" } },
              url_tags: "utm_source=facebook&utm_medium=paid&ad_id={{ad.id}}",
            },
          },
        ],
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  try {
    const readers = adReaders(config, "25");
    expect(await readAdvertising(dates, readers)).toMatchObject({
      adState: "permission",
      ads: null,
      links: null,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const actual = await readAdvertising(dates, readers);
    expect(actual).toMatchObject({
      adState: "ready",
      linkState: "ready",
      ads: { ads: [{ id, purchases: 8, click7: 6 }] },
      links: [{ id, status: "complete" }],
    });
    expect(JSON.stringify(actual)).not.toMatch(/secret|fbclid|https|test-only/);
    expect(
      fetcher.mock.calls.every(
        ([url, init]) => init.method === "GET" && new URL(url).hostname === "graph.facebook.com",
      ),
    ).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("isolates an explicit Graph API block from missing grants and connectivity failures", async () => {
  const { adReaders } = await import("./comparison");
  const blocked = () =>
    Response.json(
      { error: { message: "private provider details", code: 200, error_subcode: 5258005 } },
      { status: 400 },
    );
  const valid = () => Response.json({ data: [{ permission: "ads_read", status: "granted" }] });
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  try {
    const compare = () =>
      readComparison(testDb(), dates, now, {
        ...adReaders(config, "25"),
        shop: async () => page([order]),
      });
    request.mockResolvedValueOnce(blocked());
    const result = await compare();
    expect(result).toMatchObject({
      adState: "blocked",
      ads: null,
      links: null,
      shopState: "ready",
    });
    expect(result.orders).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("private provider");
    expect(request).toHaveBeenCalledTimes(1);
    request.mockResolvedValueOnce(valid()).mockResolvedValueOnce(blocked());
    expect((await compare()).adState).toBe("blocked");
    expect(request).toHaveBeenCalledTimes(3);
    request.mockRejectedValueOnce(new TypeError("connection timed out"));
    expect((await compare()).adState).toBe("unavailable");
    request.mockResolvedValueOnce(
      Response.json({ error: { code: 200, error_subcode: 42 } }, { status: 403 }),
    );
    expect((await compare()).adState).toBe("permission");
    expect(request).toHaveBeenCalledTimes(5);
  } finally {
    vi.unstubAllGlobals();
  }
});
