"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  compareOrders,
  diagnosticLabels,
  type Diagnostic,
  explanations,
  windowLabels,
  linkLabels,
  readAdsCsv,
  type AdsReport,
  type Interval,
} from "@/lib/meta/comparison";
import { auditLabels, readAdLinks, reviewAdSpend, type AdLink } from "@/lib/meta/ad-links";
import type { ComparisonData } from "@/server/meta/comparison";
import { decimal } from "@/server/kol/money";

export function timestamp(at: number) {
  return new Date(at + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");
}

export function AdComparison({
  from,
  to,
  initiallyOpen = false,
}: Interval & { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details className="meta-viz-panel ad-comparison" open={open}>
      <summary
        onClick={(event) => {
          event.preventDefault();
          setOpen(!open);
        }}
      >
        三方对账
      </summary>
      {open && <ComparisonPanel key={from + to} from={from} to={to} />}
    </details>
  );
}
export function LinkAudit({
  report,
  automatic,
  state,
}: {
  report: AdsReport | null;
  automatic?: AdLink[] | null;
  state?: string;
}) {
  const [fileLinks, setLinks] = useState<AdLink[]>();
  const [reviewOnly, setReviewOnly] = useState(false);
  const links = fileLinks ?? automatic;
  const [error, setError] = useState(false);
  const selected = useRef(0);
  async function inspect(file?: File) {
    const request = ++selected.current;
    setReviewOnly(false);
    setLinks(undefined);
    setError(false);
    if (!file) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw Error();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const encoding = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : "utf-8";
      const result = readAdLinks(new TextDecoder(encoding, { fatal: true }).decode(bytes));
      if (request === selected.current) setLinks(result);
    } catch {
      if (request === selected.current) setError(true);
    }
  }
  const index = useMemo(() => new Map(links?.map((l) => [l.id, l])), [links]);
  const spend = useMemo(
    () => (report && links ? reviewAdSpend(report, index) : null),
    [report, links, index],
  );
  const targets =
    spend?.rows ?? report?.ads ?? links?.map(({ id }) => ({ id, name: "", spend: 0 })) ?? [];
  const filtered =
    reviewOnly && spend?.review.size ? targets.filter((a) => spend.review.has(a.id)) : targets;
  const found = targets.filter(({ id }) => {
    const entry = index.get(id);
    return entry && entry.status !== "absent" && entry.status !== "unknown";
  }).length;
  const summary = fileLinks
    ? " · 本机文件"
    : automatic
      ? " · 广告链接已读取 " + found + " / " + targets.length
      : state === "blocked"
        ? " · Meta API 访问受限"
        : state === "unavailable"
          ? " · 接口读取失败"
          : " · 待连接";
  return (
    <details className="meta-viz-daily">
      <summary>逐条检查广告 URL 参数{summary}</summary>
      <p className="meta-filter-note">
        检查当前素材和按钮链接的来源、媒介及广告编号。站外链接单独列出。缺少参数只表示当前配置中未读到，不代表历史点击没有带参。检查结果不参与订单归因。
      </p>
      {spend && report && spend.total > 0 && (
        <section className="ad-link-priority" aria-label="有花费广告复核">
          {spend.unknown < spend.paid && (
            <p>
              <strong>
                {spend.paid} 条广告有花费，{spend.review.size} 条需复核
              </strong>
              {" · "}
              {report.currency} {decimal(spend.flagged, report.currency)}，占全部花费{" "}
              {((spend.flagged / spend.total) * 100).toFixed(1)}%
            </p>
          )}
          {spend.unknown > 0 && (
            <p>
              {spend.unknown} 条有花费的广告未能核实，涉及 {report.currency}{" "}
              {decimal(spend.unverified, report.currency)}，未计入需复核花费。
            </p>
          )}
          {spend.review.size > 0 && (
            <>
              <p className="meta-filter-note">
                优先检查花费高的广告。对照网站网址、URL
                参数和附加链接，确认实际落地时是否已自动带参。已归档广告仅供历史核对。
              </p>
              <label className="ad-confirm">
                <input
                  type="checkbox"
                  checked={reviewOnly}
                  onChange={(event) => setReviewOnly(event.target.checked)}
                />
                只看有花费且需复核的广告
              </label>
            </>
          )}
        </section>
      )}
      <details>
        <summary>备用 · 从本机选择配置文件</summary>
        <p className="meta-filter-note">
          请选择广告管理工具导出的广告配置 CSV，保留 Ad ID、Link 和 URL
          Tags。仅在当前浏览器检查来源、媒介和广告编号，文件不会上传。导出反映当前设置，空白项需核对实际跳转。
        </p>
        <input
          type="file"
          accept=".csv,.tsv"
          aria-label="选择 Meta 广告配置"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            void inspect(file);
          }}
        />
        {error && (
          <p role="alert">无法读取配置。请使用原始 CSV，检查广告编号是否重复及文件大小。</p>
        )}
        {fileLinks && (
          <button type="button" onClick={() => void inspect()}>
            移除配置
          </button>
        )}
      </details>
      {links && (
        <>
          <p className="meta-viz-caption">
            {fileLinks ? (report ? "按报表广告编号匹配" : "仅查看配置") : "来自 Meta API"} · {found}{" "}
            / {targets.length} 条
            {fileLinks && report
              ? "，另有 " +
                (links.length - targets.filter((a) => index.has(a.id)).length) +
                " 条未在报表中"
              : ""}
            {filtered.length !== targets.length && " · 当前显示 " + filtered.length + " 条"}
          </p>
          <div className="table-scroll">
            <table aria-label="广告链接检查">
              <thead>
                <tr>
                  <th>广告与编号</th>
                  {report && <th>花费（{report.currency}）</th>}
                  <th>官网链接数</th>
                  <th>检查结果</th>
                  <th>缺少的参数</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const l = index.get(a.id);
                  return (
                    <tr key={a.id}>
                      <td>
                        {a.name && (
                          <>
                            {a.name}
                            <br />
                          </>
                        )}
                        {a.id}
                        {l?.archived && <small> 已归档</small>}
                      </td>
                      {report && <td>{decimal(a.spend, report.currency)}</td>}
                      <td>{l?.destinations ?? "—"}</td>
                      <td>
                        {!fileLinks && l?.status === "absent"
                          ? "接口未返回"
                          : !fileLinks && l?.status === "missing"
                            ? "缺少参数"
                            : auditLabels[l?.status ?? "absent"]}
                      </td>
                      <td>{l?.missing.join(" · ") || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </details>
  );
}

export type ComparisonView = {
  data?: ComparisonData;
  report: AdsReport | null;
  result: ReturnType<typeof compareOrders>;
  load: () => Promise<void>;
  busy: boolean;
  error: string;
  manual: boolean;
  advanced: React.ReactNode;
};
export function ComparisonPanel({
  from,
  to,
  children,
}: Interval & { children?: (props: ComparisonView) => React.ReactNode }) {
  const [data, setData] = useState<ComparisonData>();
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(false);
  const [csv, setCsv] = useState<AdsReport>();
  const [confirmed, setConfirmed] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const selection = useRef(0);
  const lastRequest = useRef(0);
  function reset() {
    setPage(0);
    setFilter("");
  }
  const load = useCallback(async () => {
    if (controller.current) return;
    lastRequest.current = Date.now();
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");

    try {
      const response = await fetch(
        "/api/admin/kol/meta/comparison?" + new URLSearchParams({ from, to }),
        { headers: { "x-offy-report": "comparison" }, cache: "no-store", signal: request.signal },
      );
      if (!response.ok) throw Error();
      const result: ComparisonData = await response.json();
      if (!request.signal.aborted) {
        setData(result);
        if (result.offyState === "unavailable") reset();
      }
    } catch {
      if (request.signal.aborted) return;
      setData(undefined);
      setError("对账读取失败。请确认起止日期都在最近 30 个上海日历日内，或缩短范围后重试。");
    } finally {
      if (controller.current === request) {
        controller.current = null;
        setBusy(false);
      }
    }
  }, [from, to]);
  useEffect(() => {
    const interval = 300000;
    const refresh = () => {
      if (
        !document.hidden &&
        (!lastRequest.current || Date.now() - lastRequest.current >= interval)
      )
        void load();
    };
    let poll: number | undefined;
    const initial = window.setTimeout(() => {
      refresh();
      poll = window.setInterval(refresh, interval);
    }, 0);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
      controller.current?.abort();
      controller.current = null;
      selection.current = 0;
    };
  }, [load]);
  async function importFile(file?: File) {
    const id = ++selection.current;
    setCsv(undefined);
    setFileError("");
    setConfirmed(false);
    reset();
    if (!file) return;
    try {
      if (file.size > 2097152) throw Error();
      const report = readAdsCsv(await file.text(), { from, to });
      if (id === selection.current) setCsv(report);
    } catch {
      if (id === selection.current)
        setFileError("文件未采用。请检查日期、金额和广告编号，确认所需列齐全，且每条广告仅一行。");
    }
  }
  const report = csv ? (confirmed ? csv : null) : (data?.ads ?? null);
  const evidence = data?.offyState !== "unavailable" && data?.orders;
  const result = useMemo(() => compareOrders(data?.orders ?? null, report), [data, report]);
  const signals = (Object.keys(diagnosticLabels) as Diagnostic[]).filter(
    (key) => result.diagnostics[key],
  );
  function selectFilter(key: string) {
    setFilter(key);
    setPage(0);
  }
  const filtered = !evidence
    ? result.orders
    : filter === "missingLink"
      ? result.orders.filter((o) => !o.linked)
      : filter
        ? result.orders.filter(
            (o) => o.reason === filter || o.diagnostics?.some((key) => key === filter),
          )
        : result.orders;
  const needle = search.trim().replace(/^#+/, "").toLowerCase();
  const rows = needle ? filtered.filter((o) => o.number.toLowerCase().includes(needle)) : filtered;
  const visiblePage = Math.max(0, Math.min(page, Math.ceil(rows.length / 20) - 1));
  const advanced = (
    <>
      <div className="meta-viz-head">
        <div>
          <h3>从广告到付款</h3>
          <p>
            {from} 至 {to} · 上海时间 · 全店范围
          </p>
        </div>
        <button type="button" className="primary" disabled={busy} onClick={load}>
          {busy ? "读取中…" : "立即刷新"}
        </button>
      </div>
      <p className="muted">
        打开即读取，页面可见时每 5
        分钟自动刷新。沿用上方已应用的日期。排除已识别的测试记录，不受来源、广告编号或事件筛选影响。Shopify
        按期内创建且已收款的订单统计，排除取消单，退款单另列退款额。
      </p>
      {error && (
        <p role="alert" className="message error">
          {error}
        </p>
      )}
      {data && (
        <>
          <div className="ad-source-grid" role="status">
            <div>
              <b>Meta 广告</b>
              <span>
                {csv
                  ? "已选本机报表"
                  : data.ads
                    ? data.ads.ads.length + " 条广告"
                    : data.adState === "unconfigured"
                      ? "待授权"
                      : data.adState === "blocked"
                        ? "API 访问受限"
                        : "读取异常"}
              </span>
            </div>
            <div>
              <b>Shopify 订单</b>
              <span>
                {data.orders
                  ? data.orders.length + " 笔收款"
                  : data.shopState === "unconfigured"
                    ? "待连接"
                    : "读取异常"}
              </span>
            </div>
            <div>
              <b>OFFY 结账</b>
              <span>
                {data.offyState === "unavailable"
                  ? "待连接"
                  : data.offyState === "projection"
                    ? "已读取结账记录"
                    : data.lastSync
                      ? "同步于 " + timestamp(data.lastSync)
                      : "暂无同步记录"}
              </span>
            </div>
          </div>
          <p className="meta-viz-caption">本次读取于 {timestamp(data.at)} · 上海时间</p>
          {data.offyState === "unavailable" && (
            <p className="meta-snapshot-note">
              OFFY 结账记录尚未连接。可查看 Shopify 订单和访问编号，暂不判断关联或计算差额。
            </p>
          )}
          {data.offyState === "projection" && (
            <p className="meta-snapshot-note">
              只读核对已验证的结账记录。线上接口未提供完整历史点击时间及事件明细，暂不计算 7
              天差额。
            </p>
          )}
          {data.partial && !data.offyState && (
            <p className="meta-snapshot-note">所选日期的 OFFY 明细可能不完整，部分关联无法追溯。</p>
          )}
          {data.syncIncomplete && !data.offyState && (
            <p className="meta-snapshot-note">订单同步未完成或出现异常，关联数量可能偏低。</p>
          )}
          {!data.orders && (
            <p role="status" className="meta-snapshot-note">
              {data.shopState === "unconfigured"
                ? "Shopify 未配置订单读取。"
                : "Shopify 订单读取失败，请检查权限或缩短日期范围。"}{" "}
              本次不计算订单差额。
            </p>
          )}
          {!csv && (data.adState === "blocked" || data.linkState === "blocked") ? (
            <p className="meta-snapshot-note">
              Meta 拒绝了本次接口访问（200 / 5258005）。请在{" "}
              <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">
                Meta 开发者后台
              </a>{" "}
              查看验证提示，处理后点击「立即刷新」。无需增加广告管理权限。
            </p>
          ) : (
            !data.ads &&
            !csv && (
              <p className="meta-snapshot-note">
                {data.adState === "unconfigured"
                  ? "Meta 未连接，授权后会自动读取广告及链接。"
                  : data.adState === "permission"
                    ? "Meta 只读授权校验未通过。请核对系统用户和 ads_read 权限。"
                    : data.adState === "timezone"
                      ? "Meta 账户时区与上海日期不一致，已暂停比较。"
                      : "Meta 报表暂时无法读取，请检查网络和服务状态后重试。"}
              </p>
            )
          )}
        </>
      )}
      <details className="meta-viz-daily">
        <summary>
          <span>使用 Meta 导出文件</span>
          {csv ? " · 已选择" : " · 备用"}
        </summary>
        <p className="meta-filter-note">
          选择同一账户和日期范围的广告级
          CSV（简体中文或英文），每条广告一行。保留报告起止日期、广告编号、广告名称、已花费金额（含币种）、展示次数、链接点击量、网站购物次数和归因设置。
          点击口径需另含「网站购物次数 [点击后 7 天内]」，也支持「成效指标」明确为网站购买的点击后 7
          天成效列。只有购物总次数时不计算网站购买次数差。文件仅在本机处理，最多 2 MB、2,000 行。
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="选择 Meta 广告报表"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            void importFile(file);
          }}
        />
        {fileError && <p role="alert">{fileError}</p>}
        {csv && (
          <>
            <label className="ad-confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => {
                  setConfirmed(e.currentTarget.checked);
                  reset();
                }}
              />
              我已确认是 OFFY 同一账户、UTC+8、按转化时间导出的完整广告报表
            </label>
            <button type="button" onClick={() => void importFile()}>
              移除报表
            </button>
          </>
        )}
      </details>
      {csv && !confirmed && (
        <p className="meta-snapshot-note">待确认文件范围和时间口径，暂不计算差额。</p>
      )}
      <LinkAudit report={report} automatic={csv ? null : data?.links} state={data?.linkState} />
      {(data || report) && (
        <>
          <h4>点击后 7 天内的购买</h4>
          <div className="ad-stats">
            <div>
              <span>Meta 仅点击网站购买</span>
              <strong>{result.meta7 ?? "—"}</strong>
            </div>
            <div>
              <span>OFFY 可确认</span>
              <strong>
                {report && evidence && (!result.uncertain7 || result.confirmed7)
                  ? result.confirmed7
                  : "—"}
              </strong>
            </div>
            <div>
              <span>编号一致但时间或来源待核</span>
              <strong>{report && evidence ? result.uncertain7 : "—"}</strong>
            </div>
            <div>
              <span>未关联结账</span>
              <strong>{evidence ? result.orders.length - result.linked : "—"}</strong>
            </div>
            <div>
              <span>7 天点击差额</span>
              <strong>
                {!evidence || data?.partial || data?.syncIncomplete ? "—" : (result.delta7 ?? "—")}
              </strong>
            </div>
          </div>
          <p className="meta-viz-caption">
            仅核对有明确点击时间和一致广告编号的已关联订单。缺少单独的 Meta
            网站点击报表、点击时间或同步未完成时，差额显示为「—」。历史标签不会补算点击时间。
          </p>
          {report && result.meta7 === null && result.reportedClicks7 !== null && (
            <p className="meta-snapshot-note">
              仅 {result.clickRows} / {report.ads.length} 条广告有明确的 7
              天点击网站购买数据，已知小计 {result.reportedClicks7} 次。其余未填，不计算全量差额。
            </p>
          )}
          <h4>原报表与广告编号核对</h4>
          <div className="ad-stats">
            {(
              [
                [
                  "Meta " + (report && !report.website ? "全部购买" : "网站购买"),
                  result.total?.purchases,
                ],
                ["Shopify 收款订单", data?.orders?.length],
                ["已关联 OFFY 结账", evidence ? result.linked : null],
                ["与报表广告编号一致", evidence && report ? result.matched : null],
                ["网站购买次数差", evidence ? result.delta : null],
              ] as const
            ).map(([label, n]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{n ?? "—"}</strong>
              </div>
            ))}
          </div>
          <p className="meta-viz-caption">
            次数差为 Meta
            网站购买次数减去编号一致的付款订单数。平台归因窗口、跨设备购买、日期和授权范围都会影响结果。不能将差额直接当作漏单，也不能据此确定某笔订单由
            Meta 认领。
          </p>
          {data && !data.offyState && (
            <>
              <h4>OFFY 站内事件次数</h4>
              <div className="ad-event-counts">
                {(
                  [
                    ["页面浏览", data.events.PageView],
                    ["商品浏览", data.events.ViewContent],
                    ["加购", data.events.AddToCart],
                    ["结账准备", data.events.CheckoutReady],
                  ] as const
                ).map(([k, v]) => (
                  <span key={k}>
                    {k} <b>{v}</b>
                  </span>
                ))}
              </div>
              <p className="meta-viz-caption">结账准备表示取得收银台链接，未确认顾客打开或付款。</p>
            </>
          )}
          {report && result.total && (
            <>
              <h4>
                Meta · {csv ? "本机 CSV" : "只读接口"} · {report.currency}
              </h4>
              {!report.website && (
                <p className="meta-snapshot-note">
                  报表只有 Purchases，可能含其他渠道。仅展示总购买数，网站购买次数差保持空白。
                </p>
              )}
              <p className="meta-viz-caption">
                花费 {decimal(result.total.spend, report.currency)} · 展示{" "}
                {result.total.impressions ??
                  (result.reportedImpressions === null
                    ? "—"
                    : `${result.reportedImpressions}（已知小计，${result.impressionRows}/${result.ads.length} 条）`)}{" "}
                · 链接点击 {result.total.clicks} · {result.ads.length} 条广告
              </p>
              {result.impressionRows < result.ads.length && (
                <p className="meta-viz-caption">
                  Meta 未返回 {result.ads.length - result.impressionRows}{" "}
                  条零花费广告的展示次数，表中以「—」标记。
                </p>
              )}
              <div className="table-scroll">
                <table aria-label="广告级对账">
                  <thead>
                    <tr>
                      <th>广告与编号</th>
                      <th>归因设置</th>
                      <th>花费</th>
                      <th>展示</th>
                      <th>链接点击</th>
                      <th>{report.website ? "网站购买" : "购买"}</th>
                      <th>编号一致订单</th>
                      <th>Meta 7 天点击</th>
                      <th>OFFY 7 天可确认</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.ads.map((a) => (
                      <tr key={a.id}>
                        <td>
                          {a.name}
                          <br />
                          {a.id}
                        </td>
                        <td>{a.attribution}</td>
                        <td>{decimal(a.spend, report.currency)}</td>
                        <td>{a.impressions ?? "—"}</td>
                        <td>{a.clicks}</td>
                        <td>{a.purchases}</td>
                        <td>{evidence ? a.matched : "—"}</td>
                        <td>{a.click7 ?? "—"}</td>
                        <td>{evidence && (!a.uncertain7 || a.confirmed7) ? a.confirmed7 : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {data?.orders && (
            <>
              <h4>Shopify 各币种收款</h4>
              {result.money.length ? (
                <div className="table-scroll">
                  <table aria-label="各币种收款">
                    <thead>
                      <tr>
                        <th>币种</th>
                        <th>收款</th>
                        <th>退款</th>
                        <th>收款减退款</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.money.map((row) => (
                        <tr key={row.currency}>
                          <td>{row.currency}</td>
                          {[row.paid, row.refunded, row.net].map((v, i) => (
                            <td key={i}>{decimal(v, row.currency)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>所选时间内没有符合条件的收款订单。</p>
              )}
              {!!result.orders.length && (
                <>
                  <h4>按订单核对</h4>
                  <p className="meta-viz-caption">
                    仅当同次结账有付费来源、广告编号和点击标记，且与报表一致、来源无冲突时才匹配。Shopify
                    只核对首次和末次访问。
                  </p>
                  {signals.length > 0 && (
                    <>
                      <p className="meta-viz-caption">
                        按已验证的结账订单统计，每项按订单去重，各项可能重叠。选择一项查看明细，再次点击取消筛选。
                      </p>
                      <div
                        role="group"
                        aria-label="结账来源与缺参统计"
                        className="meta-viz-tabs ad-signals"
                      >
                        {signals.map((key) => (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={filter === key}
                            onClick={() => selectFilter(filter === key ? "" : key)}
                          >
                            {diagnosticLabels[key]} <strong>{result.diagnostics[key]}</strong>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="ad-event-counts">
                    <input
                      type="search"
                      aria-label="查找订单号"
                      placeholder="查找订单号"
                      maxLength={100}
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(0);
                      }}
                    />
                    {evidence && (
                      <select
                        aria-label="按核对结果筛选"
                        value={filter}
                        onChange={(e) => selectFilter(e.target.value)}
                      >
                        <option value="">全部订单（{result.orders.length}）</option>
                        <option value="missingLink">
                          仅未关联结账（{result.orders.length - result.linked}）
                        </option>
                        {result.reasons.map(([key, n]) => (
                          <option key={key} value={key}>
                            {explanations[key]}（{n}）
                          </option>
                        ))}
                        {signals.length > 0 && (
                          <optgroup label="结账来源与缺参">
                            {signals.map((key) => (
                              <option key={key} value={key}>
                                {diagnosticLabels[key]}（{result.diagnostics[key]}）
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    )}
                    <span>{rows.length} 笔</span>
                  </div>
                  {rows.length === 0 && (
                    <p className="meta-snapshot-note">当前范围内未找到符合条件的订单。</p>
                  )}
                  <div className="table-scroll">
                    <table aria-label="订单对账明细">
                      <thead>
                        <tr>
                          <th>订单</th>
                          <th>核对结果</th>
                          <th>结账来源与缺参</th>
                          <th>OFFY 广告编号</th>
                          <th>Shopify 首次 / 末次广告编号</th>
                          <th>7 天点击核对</th>
                          <th>OFFY 首次 / 最近点击（上海时间）</th>
                          <th>Shopify 来源应用</th>
                          <th>有效结账关联</th>
                          <th>收款</th>
                          <th>退款</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(visiblePage * 20, (visiblePage + 1) * 20).map((row) => (
                          <tr key={row.number}>
                            <td>{row.number}</td>
                            <td>{evidence ? explanations[row.reason] : "待连接 OFFY"}</td>
                            <td>
                              {row.diagnostics?.length
                                ? row.diagnostics.map((key) => (
                                    <div key={key}>{diagnosticLabels[key]}</div>
                                  ))
                                : "—"}
                            </td>
                            <td>{row.offy ?? "—"}</td>
                            <td>
                              {row.shopifyFirst ?? "—"} /{" "}
                              {row.shopifyLast === undefined
                                ? (row.shopify ?? "—")
                                : (row.shopifyLast ?? "—")}
                            </td>
                            <td>{evidence ? windowLabels[row.window] : "—"}</td>
                            <td>
                              {row.paidClicks ? (
                                <>
                                  {row.paidClicks.first.id} · {timestamp(row.paidClicks.first.at)}
                                  <br />
                                  {row.paidClicks.last.id} · {timestamp(row.paidClicks.last.at)}
                                </>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td>
                              {row.channel ?? "—"}
                              {!row.linked && row.returnMarker && (
                                <>
                                  <br />
                                  有回跳标记
                                </>
                              )}
                            </td>
                            <td>
                              {!evidence
                                ? "—"
                                : row.linkState
                                  ? linkLabels[row.linkState]
                                  : row.linked
                                    ? "有"
                                    : "无"}
                            </td>
                            <td>
                              {decimal(row.paid, row.currency)} {row.currency}
                            </td>
                            <td>
                              {decimal(row.refunded, row.currency)} {row.currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {rows.length > 20 && (
                    <div className="ad-event-counts">
                      <button
                        type="button"
                        disabled={!visiblePage}
                        onClick={() => setPage(visiblePage - 1)}
                      >
                        上一页
                      </button>{" "}
                      {visiblePage + 1} / {Math.ceil(rows.length / 20)}{" "}
                      <button
                        type="button"
                        disabled={(visiblePage + 1) * 20 >= rows.length}
                        onClick={() => setPage(visiblePage + 1)}
                      >
                        下一页
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </>
  );
  return children
    ? children({ data, report, result, load, busy, error, manual: !!csv, advanced })
    : advanced;
}
