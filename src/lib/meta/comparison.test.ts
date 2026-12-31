import { describe, it, expect } from "vitest";
import { readAdsCsv, compareOrders, paidTag, type ProofOrder } from "./comparison";
const range = { from: "2026-12-20", to: "2026-12-26" };
const id = "120257887844680211";
const headers =
  "Reporting starts,Reporting ends,Ad ID,Ad name,Amount spent (CNY),Impressions,Link clicks,Website purchases,Attribution setting";
const line = "2026-12-20,2026-12-26," + id + ',"招牌,广告",15.99,400,35,17,7-day click';
const csv = headers + "\n" + line;
const order: ProofOrder = {
  number: "#12",
  currency: "USD",
  paid: 4000,
  refunded: 590,
  offy: id,
  shopify: id,
  linked: true,
  hasRef: true,
  conflict: false,
  click: true,
  checkoutClick: true,
  pending: false,
};
describe("三方对账口径", () => {
  it("reports only the known impression subtotal in a mixed report and keeps CSV counts strict", () => {
    const report = readAdsCsv(csv, range);
    report.ads.push({ ...report.ads[0], id: "12345", spend: 0, impressions: null, purchases: 1 });
    const result = compareOrders([], report);
    expect(result.total).toMatchObject({ spend: 1599, impressions: null, purchases: 18 });
    expect(result.impressionRows).toBe(1);
    expect(result.reportedImpressions).toBe(400);
    expect(() => readAdsCsv(csv.replace("15.99,400,", "0,,"), range)).toThrow();
  });

  it("preserves long IDs and distinct platform claims without inventing missing orders", () => {
    const ads = readAdsCsv(csv, range);
    expect(ads).toMatchObject({
      currency: "CNY",
      website: true,
      ads: [{ id, spend: 1599, impressions: 400, clicks: 35, purchases: 17 }],
    });
    const result = compareOrders(
      [
        order,
        {
          ...order,
          number: "#13",
          currency: "SGD",
          offy: null,
          shopify: null,
          click: false,
          hasRef: false,
          linked: false,
        },
      ],
      ads,
    );
    expect(result).toMatchObject({
      delta: 16,
      matched: 1,
      orders: [{ reason: "matched" }, { reason: "noRef" }],
      money: [
        { currency: "USD", paid: 4000, refunded: 590, net: 3410 },
        { currency: "SGD", net: 3410 },
      ],
    });
  });
  it("separates conflicts, off-report orders, unavailable evidence, click and journey-only cases", () => {
    const rows = [
      { ...order, shopify: "1" },
      { ...order, offy: "1", shopify: null },
      { ...order, offy: null, linked: false },
      { ...order, offy: null, shopify: null },
      { ...order, offy: null, shopify: null, click: false, linked: false },
    ];
    expect(compareOrders(rows, readAdsCsv(csv, range)).orders.map((o) => o.reason)).toEqual([
      "conflict",
      "outside",
      "journey",
      "click",
      "unlinked",
    ]);
    expect(compareOrders([order], null).delta).toBeNull();
    expect(compareOrders(null, readAdsCsv(csv, range)).delta).toBeNull();
    expect(
      compareOrders([order], readAdsCsv(csv.replace("Website purchases", "Purchases"), range))
        .delta,
    ).toBeNull();
  });
  it("rejects mismatched dates, precision loss, duplicate ads, missing metrics and mixed totals", () => {
    for (const bad of [
      csv + "\n" + line,
      csv.replace("12-20", "12-19"),
      csv.replace(id, "1.20E+17"),
      csv.replace("Website purchases", "Results"),
      csv.replace("15.99", "15.993"),
      csv.replace("35,17", "35,-2"),
    ])
      expect(() => readAdsCsv(bad, range)).toThrow();
  });
  it("reads Chinese Ads Manager exports without treating purchases or results as website purchases", () => {
    const columns =
      "报告开始日期,报告结束日期,广告编号,广告名称,已花费金额 (CNY),展示次数,链接点击量,购物次数,归因设置,成效,账户编号";
    const record = line + ",25,101";
    const text = columns + "\n" + record;
    const report = readAdsCsv(text, range);
    expect(report).toMatchObject({
      website: false,
      currency: "CNY",
      ads: [{ id, name: "招牌,广告", spend: 1599, impressions: 400, clicks: 35, purchases: 17 }],
    });
    expect(compareOrders([order], report)).toMatchObject({ matched: 1, delta: null });
    expect(readAdsCsv(text.replace("购物次数", "网站购物次数"), range).website).toBe(true);
    expect(() => readAdsCsv(text.replace("成效", "Ad ID"), range)).toThrow("duplicate_header");
    expect(() => readAdsCsv(text.replace("购物次数", "成效次数"), range)).toThrow("missing_column");
    expect(() =>
      readAdsCsv(text + "\n" + record.replace(id, "123456").replace("101", "202"), range),
    ).toThrow("mixed_accounts");
  });
  it("requires paid Meta tags and detects conflicting tags", () => {
    expect(paidTag({ utm_source: "google", utm_medium: "paid", ad_id: id }).id).toBeNull();
    expect(
      paidTag({ utm_source: "ig", utm_medium: "paid", ad_id: id, utm_content: "2" }).conflict,
    ).toBe(true);
    expect(
      paidTag({ utm_source: "instagram", utm_medium: "paid_social", utm_content: id }).id,
    ).toBe(id);
  });
});

it("counts only in-window, unambiguous checkout clicks separately from historical matches", () => {
  const createdAt = Date.parse("2026-12-23T00:00:00Z");
  const first = { id, at: createdAt - 7 * 86400000 };
  const paidClicks = { first, last: first };
  const base = { ...order, click: true, createdAt, paidClicks };
  const ads = readAdsCsv(headers + ",Website purchases [7-day click]\n" + line + ",12", range);
  const rows = [
    base,
    { ...base, createdAt: createdAt + 1 },
    { ...base, createdAt: first.at - 1 },
    { ...base, paidClicks: { ...paidClicks, ambiguous: true as const } },
    { ...base, conflict: true },
    order,
  ];
  const result = compareOrders(rows, ads);
  expect(result.ads[0]).toMatchObject({ purchases: 17, click7: 12, confirmed7: 1 });
  expect(result.orders.map((r) => r.window)).toEqual([
    "within",
    "expired",
    "undated",
    "ambiguous",
    "conflict",
    "undated",
  ]);
  expect(result.confirmed7).toBe(1);
  expect(result.delta7).toBeNull();
  expect(compareOrders([base], ads).delta7).toBe(11);
  expect(compareOrders([base], readAdsCsv(csv, range)).delta7).toBeNull();
  expect(
    compareOrders([base], readAdsCsv(headers + ",购物次数 [点击后 7 天内]\n" + line + ",90", range))
      .delta7,
  ).toBeNull();
});

it("accepts only explicit website action results and never turns a partial breakdown into a total", () => {
  const head =
    headers.replace("Website purchases", "Purchases") + ",成效指标,成效 [点击后 7 天的所有转化]";
  const explicit = line + ",actions:offsite_conversion.fb_pixel_purchase,6";
  const input = head + "\n" + explicit + "\n" + line.replace(id, "44") + ",actions:purchase,100";
  const parsed = readAdsCsv(input, range);
  expect(parsed.ads.map((a) => a.click7)).toEqual([6, undefined]);
  expect(compareOrders([], parsed)).toMatchObject({
    meta7: null,
    delta7: null,
    clickRows: 1,
    reportedClicks7: 6,
  });
  expect(compareOrders([], readAdsCsv(head + "\n" + explicit, range))).toMatchObject({
    meta7: 6,
    delta: null,
  });
  expect(
    compareOrders([], readAdsCsv(head + "\n" + explicit.slice(0, -1), range)).meta7,
  ).toBeNull();
});

it("only recognizes the exact SiteLink source and keeps long IDs as strings", () => {
  const tags = { utm_medium: "PAID_SOCIAL", utm_content: id };
  for (const utm_source of ["facebook-SiteLink", "FACEBOOK-sitelink"]) {
    expect(paidTag({ ...tags, utm_source })).toEqual({ id, conflict: false });
    expect(paidTag({ ...tags, utm_source, ad_id: "42" })).toEqual({ id: null, conflict: true });
  }
  for (const utm_source of [
    "facebook-SiteLink-old",
    "facebook-SiteLink ",
    "xfacebook-SiteLink",
    "fb-sitelink",
    "",
  ]) {
    expect(paidTag({ ...tags, utm_source }).id).toBeNull();
  }
});

it("never credits an unpaired, ambiguous, conflicting or impossible click", () => {
  const createdAt = 2000,
    first = { id, at: 1000 };
  const candidates = [
    { ...order, checkoutClick: false },
    { ...order, click: false },
    { ...order, linked: false },
    { ...order, hasRef: false },
    { ...order, paidClicks: { first, last: first, ambiguous: true as const } },
    { ...order, paidClicks: { first: { ...first, id: "456" }, last: first } },
    { ...order, paidClicks: { first, last: { ...first, id: "123" } } },
    { ...order, createdAt, paidClicks: { first, last: { ...first, at: createdAt + 1 } } },
  ];
  const result = compareOrders(candidates, readAdsCsv(csv, range));
  expect(result.matched).toBe(0);
  expect(result.ads[0].matched).toBe(0);
  expect(result.confirmed7).toBe(0);
});
