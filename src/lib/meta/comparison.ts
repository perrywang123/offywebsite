import { parseCsv, reportMoney } from "@/lib/collabs/reports";
import {
  facebookSiteLink,
  metaIdPattern,
  metaPaidMedia,
  metaPaidSources,
  paidTag,
  type MetaSource,
  type PaidClicks,
} from "./events";

export type Interval = { from: string; to: string };
export type AdLine = {
  id: string;
  name: string;
  spend: number;
  impressions: number | null;
  clicks: number;
  purchases: number;
  attribution: string;
  click7?: number;
};
export type AdsReport = { currency: string; website: boolean; ads: AdLine[] };
export const linkLabels = {
  verified: "已验证",
  noRef: "没有结账编号",
  duplicate: "结账编号重复",
  unverified: "有编号，未找到验证记录",
  noEvent: "编号已验证，缺少保留的结账事件",
  invalidRef: "结账编号未通过验证",
  notSynced: "编号与事件存在，缺少订单关联",
};
export const diagnosticLabels = {
  siteLink: "Facebook 附加链接",
  missingSource: "缺少来源",
  missingMedium: "缺少媒介",
  missingId: "缺少有效广告编号",
  missingClick: "缺少同次点击标记",
  otherSource: "来源不在允许范围",
  otherMedium: "非付费媒介",
};
export type Diagnostic = keyof typeof diagnosticLabels;

// Evaluate one observation at a time. Never take a marker from another row or a Shopify visit.
export function checkoutEvidence(source: MetaSource, click: boolean) {
  const tag = paidTag(source);
  const platform = source.utm_source?.toLowerCase();
  const medium = source.utm_medium?.toLowerCase();
  const recognized = metaPaidSources.includes(platform ?? "");
  const paid = metaPaidMedia.includes(medium ?? "");
  const hasId = [source.ad_id, source.utm_content].some((v) => v && metaIdPattern.test(v));
  const diagnostics: Diagnostic[] = [];
  if (platform === facebookSiteLink) diagnostics.push("siteLink");
  if (
    click ||
    platform === facebookSiteLink ||
    (recognized && (paid || hasId)) ||
    (!platform && paid && hasId)
  ) {
    if (!platform) diagnostics.push("missingSource");
    else if (!recognized) diagnostics.push("otherSource");
    if (!medium) diagnostics.push("missingMedium");
    else if (!paid) diagnostics.push("otherMedium");
    if (!hasId) diagnostics.push("missingId");
    if (!click) diagnostics.push("missingClick");
  }
  return { ...tag, paired: click && !!tag.id, diagnostics };
}
export type ProofOrder = {
  createdAt?: number;
  paidClicks?: PaidClicks;
  channel?: "Headless" | "Shop" | "其他";
  returnMarker?: boolean;
  linkState?: keyof typeof linkLabels;
  shopifyFirst?: string | null;
  shopifyLast?: string | null;
  number: string;
  currency: string;
  paid: number;
  refunded: number;
  linked: boolean;
  hasRef: boolean;
  offy: string | null;
  shopify: string | null;
  conflict: boolean;
  click: boolean;
  checkoutClick: boolean;
  diagnostics?: Diagnostic[];
  pending: boolean;
};
export { paidTag } from "./events";
export function exactCount(value: string) {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) throw Error("invalid_count");
  const n = Number(value.replaceAll(",", ""));
  if (!Number.isSafeInteger(n)) throw Error("invalid_count");
  return n;
}
export function validateReport(report: AdsReport) {
  const seen = new Set<string>();
  for (const row of report.ads) {
    if (
      !metaIdPattern.test(row.id) ||
      seen.has(row.id) ||
      row.name.length > 500 ||
      row.attribution.length > 250 ||
      (row.impressions === null && row.spend !== 0) ||
      [
        row.purchases,
        row.spend,
        row.clicks,
        ...(row.impressions === null ? [] : [row.impressions]),
        ...(row.click7 === undefined ? [] : [row.click7]),
      ].some((n) => n < 0 || !Number.isSafeInteger(n) || n > Number.MAX_SAFE_INTEGER / 2000)
    )
      throw Error("invalid_ad");
    seen.add(row.id);
  }
  if (seen.size > 2000) throw Error("too_many_ads");
  return report;
}
const adHeaders = new Map([
  ["报告开始日期", "reporting starts"],
  ["报告结束日期", "reporting ends"],
  ["账户编号", "account id"],
  ["广告编号", "ad id"],
  ["广告名称", "ad name"],
  ["归因设置", "attribution setting"],
  ["展示次数", "impressions"],
  ["链接点击量", "link clicks"],
  ["购物次数", "purchases"],
  ["网站购物次数", "website purchases"],
  ["成效指标", "result indicator"],
  ["成效 [点击后 7 天的所有转化]", "results [7-day click]"],
  ["网站购物次数 [点击后 7 天内]", "website purchases [7-day click]"],
  ["website purchases [7-day click attribution]", "website purchases [7-day click]"],
]);

// One reporting interval per ad. An untyped result is never a website purchase.
export function readAdsCsv(csv: string, period: Interval): AdsReport {
  const { headers, rows } = parseCsv(csv);
  const values = headers.map((v) => {
    const name = v.trim().toLowerCase();
    return adHeaders.get(name) ?? name.replace(/^已花费金额 (?=\([a-z]{3}\)$)/, "amount spent ");
  });
  if (new Set(values).size !== values.length) throw Error("duplicate_header");
  const spend = values.filter((h) => /^amount spent \([a-z]{3}\)$/.test(h));
  if (spend.length !== 1) throw Error("missing_currency");
  const currency = spend[0].slice(-4, -1).toUpperCase();
  const website = values.includes("website purchases");
  const accounts = new Set<string>();
  const ads = rows.map((row) => {
    function field(name: string) {
      const v = row[values.indexOf(name)];
      if (v === undefined) throw Error("missing_column");
      return v.trim();
    }
    if (field("reporting starts") !== period.from || field("reporting ends") !== period.to)
      throw Error("wrong_period");
    if (values.includes("account id")) accounts.add(field("account id"));
    const attribution = field("attribution setting");
    if (!attribution) throw Error("missing_window");
    const purchases = field(website ? "website purchases" : "purchases");
    const clickColumn = "website purchases [7-day click]";
    const isWebsiteResult =
      values.includes("result indicator") &&
      field("result indicator") === "actions:offsite_conversion.fb_pixel_purchase";
    const click7 = values.includes(clickColumn)
      ? field(clickColumn)
      : isWebsiteResult && values.includes("results [7-day click]")
        ? field("results [7-day click]")
        : "";
    return {
      id: field("ad id"),
      name: field("ad name"),
      attribution,
      spend: reportMoney(field(spend[0]), currency, "dot"),
      impressions: exactCount(field("impressions")),
      clicks: exactCount(field("link clicks") || "0"),
      purchases: exactCount(purchases || "0"),
      ...(click7 ? { click7: exactCount(click7) } : {}),
    };
  });
  if (accounts.size > 1) throw Error("mixed_accounts");
  return validateReport({ currency, website, ads });
}
export const explanations = {
  matched: "OFFY 与广告报表编号一致",
  outside: "广告编号未在本次报表中找到",
  conflict: "来源编号冲突",
  unpaired: "付费编号缺少同次点击证据",
  ambiguous: "点击来源无法确认",
  journey: "仅 Shopify 访问有广告编号",
  local: "OFFY 有付费编号，待对报表",
  click: "仅有点击线索",
  noRef: "没有 OFFY 结账编号",
  unlinked: "有编号，未找到已验证关联",
  pending: "Shopify 访问历程未就绪",
  noTag: "缺少可信的 Meta 付费标签",
};
type Reason = keyof typeof explanations;
export const windowLabels = {
  within: "7 天内",
  expired: "超过 7 天",
  undated: "缺少有效点击时间",
  ambiguous: "后续来源不明",
  conflict: "来源冲突",
  excluded: "无可核对的付费编号",
};

function clickWindow(o: ProofOrder, reason: Reason): keyof typeof windowLabels {
  if (reason === "conflict") return "conflict";
  const { paidClicks: clicks, createdAt } = o;
  if (clicks?.ambiguous) return "ambiguous";
  if (reason === "ambiguous") return "undated";
  if (reason !== "matched" || !o.hasRef || !o.linked) return "excluded";
  if (!clicks || !createdAt || !o.click || clicks.last.at > createdAt) return "undated";
  return createdAt - clicks.last.at <= 7 * 86400000 ? "within" : "expired";
}
function summarizeOptionalMetric(ads: AdLine[], key: "impressions" | "click7") {
  let rows = 0,
    sum = 0;
  for (const ad of ads) {
    const count = ad[key];
    if (count == null) continue;
    rows++;
    sum += count;
  }
  return { rows, subtotal: rows ? sum : null, total: rows && rows === ads.length ? sum : null };
}

export function compareOrders(input: ProofOrder[] | null, report: AdsReport | null) {
  const lines = new Map(
    report?.ads.map((row) => [row.id, { ...row, matched: 0, confirmed7: 0, uncertain7: 0 }]),
  );
  const money = new Map<
    string,
    { currency: string; paid: number; refunded: number; net: number }
  >();
  const reasons = new Map<Reason, number>();
  const diagnostics: Partial<Record<Diagnostic, number>> = {};
  let confirmed7 = 0,
    uncertain7 = 0;
  let matched = 0,
    linked = 0;
  const orders = (input ?? []).map((order) => {
    const { currency, paid, refunded, offy, shopify } = order;
    const sum = money.get(currency) ?? { currency, paid: 0, refunded: 0, net: 0 };
    sum.paid += paid;
    sum.refunded += refunded;
    sum.net = sum.paid - sum.refunded;
    money.set(currency, sum);
    if (order.linked) linked++;
    for (const key of new Set(order.diagnostics)) diagnostics[key] = (diagnostics[key] ?? 0) + 1;
    const clicks = order.paidClicks;
    let reason: Reason;
    if (
      order.conflict ||
      (offy && shopify && offy !== shopify) ||
      (clicks && (clicks.first.id !== clicks.last.id || (offy && clicks.last.id !== offy)))
    )
      reason = "conflict";
    else if (clicks?.ambiguous || (clicks && order.createdAt && clicks.last.at > order.createdAt))
      reason = "ambiguous";
    else if (order.hasRef && order.linked && offy && (!order.checkoutClick || !order.click))
      reason = "unpaired";
    else if (order.hasRef && order.linked && offy) {
      const ad = lines.get(offy);
      if (ad) {
        ad.matched++;
        matched++;
        reason = "matched";
      } else reason = report ? "outside" : "local";
    } else if (shopify) reason = "journey";
    else if (order.click) reason = "click";
    else if (!order.hasRef) reason = "noRef";
    else if (!order.linked) reason = "unlinked";
    else reason = order.pending ? "pending" : "noTag";
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    const window = clickWindow(order, reason);
    if (window === "within") {
      confirmed7++;
      lines.get(offy!)!.confirmed7++;
    } else if (reason === "matched" && window !== "expired") {
      uncertain7++;
      lines.get(offy!)!.uncertain7++;
    }
    return { ...order, reason, window };
  });
  const impressions = summarizeOptionalMetric(report?.ads ?? [], "impressions");
  const {
    rows: clickRows,
    subtotal: reportedClicks7,
    total: meta7,
  } = summarizeOptionalMetric(report?.ads ?? [], "click7");
  const total = report
    ? {
        spend: report.ads.reduce((sum, ad) => sum + ad.spend, 0),
        impressions: impressions.total,
        clicks: report.ads.reduce((sum, ad) => sum + ad.clicks, 0),
        purchases: report.ads.reduce((sum, ad) => sum + ad.purchases, 0),
      }
    : undefined;
  return {
    orders,
    confirmed7,
    uncertain7,
    impressionRows: impressions.rows,
    reportedImpressions: impressions.subtotal,
    meta7,
    clickRows,
    reportedClicks7,
    delta7: meta7 !== null && input && !uncertain7 ? meta7 - confirmed7 : null,
    linked,
    matched,
    reasons: [...reasons],
    diagnostics,
    money: [...money.values()],
    ads: [...lines.values()],
    total,
    delta: report?.website && total && input ? total.purchases - matched : null,
  };
}
