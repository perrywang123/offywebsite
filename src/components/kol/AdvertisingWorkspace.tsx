"use client";

import { useState } from "react";
import { ComparisonPanel, LinkAudit, timestamp, type ComparisonView } from "./AdComparison";
import { MetaDiagnostics } from "./MetaDiagnostics";
import { AdPerformance } from "./AdPerformance";
import { AdOrders, AdSheet, type Category } from "./AdOrders";
import { Icon, type Sheet } from "./AdAnalysisUi";
import type { Interval } from "@/lib/meta/comparison";

const tabs = ["投放效果", "订单归因", "站内漏斗", "追踪健康"];
const day = 86400000;
function ranges(now: number) {
  const local = now + 8 * 3600000;
  const date = (offset: number) => new Date(local - offset * day).toISOString().slice(0, 10);
  const sinceMonday = (new Date(local).getUTCDay() + 6) % 7;
  const to = date(0);
  return {
    week: { from: date(6), to },
    previous: { from: date(sinceMonday + 7), to: date(sinceMonday + 1) },
    month: { from: date(29), to },
  };
}
function validPeriod({ from, to }: Interval) {
  const { month } = ranges(Date.now());
  return (
    from >= month.from &&
    to <= month.to &&
    from <= to &&
    [from, to].every(
      (value) =>
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(Date.parse(value)) &&
        new Date(value).toISOString().slice(0, 10) === value,
    )
  );
}
function initialPeriod() {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const period = { from: params.get("from") ?? "", to: params.get("to") ?? "" };
    if (validPeriod(period)) return period;
  }
  return ranges(Date.now()).week;
}
function Period({ range, apply }: { range: Interval; apply: (p: Interval) => void }) {
  const spans = ranges(Date.now());
  const preset = Object.entries(spans).find(
    ([, p]) => p.from === range.from && p.to === range.to,
  )?.[0];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(range);
  return (
    <div className="date-picker">
      <label className="period">
        <Icon name="calendar" />
        <select
          aria-label="选择报表时段，北京时间"
          value={editing ? "custom" : (preset ?? "chosen")}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "custom") {
              setDraft(range);
              setEditing(true);
              return;
            }
            setEditing(false);
            if (v in spans) apply(spans[v as keyof typeof spans]);
          }}
        >
          {(["week", "previous", "month"] as const).map((key, i) => (
            <option value={key} key={key}>
              {spans[key].from.slice(5)} – {spans[key].to.slice(5)} ·{" "}
              {["近 7 天", "上周", "近 30 天"][i]}
            </option>
          ))}
          {!preset && (
            <option value="chosen">
              {range.from.slice(5)} – {range.to.slice(5)}
            </option>
          )}
          <option value="custom">自定义日期</option>
        </select>
        <Icon name="down" s={14} />
      </label>
      {editing && (
        <form
          className="custom-dates"
          onSubmit={(e) => {
            e.preventDefault();
            if (validPeriod(draft)) {
              apply(draft);
              setEditing(false);
            }
          }}
        >
          {(["from", "to"] as const).map((k, i) => (
            <label key={k}>
              {i ? "结束日期" : "开始日期"}
              <input
                type="date"
                required
                value={draft[k]}
                min={spans.month.from}
                max={spans.month.to}
                onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              />
            </label>
          ))}
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setEditing(false)}>
              取消
            </button>
            <button type="submit" className="primary" disabled={!validPeriod(draft)}>
              应用日期
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
function DataIssues({ view }: { view: ComparisonView }) {
  const { data, report, error, busy, manual } = view;
  if (!data)
    return (
      <div className="panel quiet" role={error ? "alert" : "status"}>
        {error || "正在读取 Meta、OFFY 与 Shopify…"}
      </div>
    );
  const missing = manual
    ? report
      ? "已切换到本机上传的广告报表"
      : "请在高级核对中确认报表口径"
    : report
      ? null
      : ((
          {
            unconfigured: "Meta 未连接",
            blocked: "Meta API 访问受限",
            permission: "Meta 只读授权待核实",
            timezone: "Meta 账户时区不一致",
          } as Record<string, string>
        )[data.adState] ?? "Meta 报表读取失败");
  const issues = [
    missing,
    !data.orders && "Shopify 订单未读到",
    data.offyState === "unavailable" && "OFFY 结账记录待连接",
    !data.offyState && data.partial && "部分站内记录已过期",
    !data.offyState && data.syncIncomplete && "订单同步尚不完整",
    busy && "正在刷新，当前为上次读取结果",
  ].filter(Boolean);
  return issues.length ? (
    <p role="status" className="source-notice">
      {issues.join(" · ")}
    </p>
  ) : null;
}

export function AdvertisingWorkspace({ onConnection }: { onConnection?: () => void }) {
  const [range, setRange] = useState(initialPeriod);
  const [tab, setTab] = useState(0);
  const [filter, setFilter] = useState<Category>("all");
  const [stack, setStack] = useState<Sheet[]>([]);
  const top = stack.at(-1);
  function open(sheet: Sheet) {
    setStack((entries) => [
      ...entries.filter(
        (e) => !(e.type === sheet.type && "key" in e && "key" in sheet && e.key === sheet.key),
      ),
      sheet,
    ]);
  }
  function apply(p: Interval) {
    setRange(p);
    setFilter("all");
    setStack([]);
  }
  function choose(index: number) {
    setTab(index);
    if (index === 1) setFilter("all");
  }
  return (
    <ComparisonPanel {...range} key={range.from + range.to}>
      {(view) => (
        <>
          <div className="ad-workspace">
            <div className="topline">
              <div className="mast">
                <h1>广告分析</h1>
              </div>
              <div className="act">
                <button
                  className="guide"
                  aria-label="数据说明"
                  onClick={() => open({ type: "guide" })}
                >
                  <Icon name="info" />
                  <span>数据说明</span>
                </button>
                <button
                  className="primary"
                  aria-label="查订单"
                  onClick={() => open({ type: "search" })}
                >
                  <Icon name="search" />
                  查订单
                </button>
              </div>
            </div>
            <div className="bar">
              <nav aria-label="分析视图" role="tablist">
                {tabs.map((name, i) => (
                  <button
                    role="tab"
                    key={name}
                    id={"analysis-tab-" + i}
                    tabIndex={tab === i ? 0 : -1}
                    aria-controls="ad-report"
                    aria-selected={tab === i}
                    aria-current={tab === i ? "page" : undefined}
                    onClick={() => choose(i)}
                    onKeyDown={(e) => {
                      const target = (
                        {
                          ArrowRight: (i + 1) % tabs.length,
                          ArrowLeft: (i + tabs.length - 1) % tabs.length,
                          Home: 0,
                          End: tabs.length - 1,
                        } as Record<string, number>
                      )[e.key];
                      if (target === undefined) return;
                      e.preventDefault();
                      choose(target);
                      document.getElementById("analysis-tab-" + target)?.focus();
                    }}
                  >
                    {name}
                  </button>
                ))}
              </nav>
              {tab < 2 ? (
                <Period range={range} apply={apply} />
              ) : (
                <span className="fixeddate">
                  <Icon name="clock" />
                  {tab === 2 ? "独立筛选 · 上海时间" : "各项时段单列"}
                </span>
              )}
            </div>
            {top && (
              <AdSheet
                entry={top}
                open={open}
                view={view}
                close={() => setStack([])}
                back={stack.length > 1 ? () => setStack((prev) => prev.slice(0, -1)) : undefined}
              />
            )}
          </div>
          <div role="tabpanel" id="ad-report" aria-labelledby={"analysis-tab-" + tab}>
            {tab < 2 ? (
              <div className="ad-workspace">
                <div className="page">
                  <DataIssues view={view} />
                  {(view.data || view.error) &&
                    (tab === 0 ? (
                      <AdPerformance
                        view={view}
                        open={open}
                        previous={() => apply(ranges(Date.now()).previous)}
                        goOrders={(category) => {
                          setFilter(category);
                          setTab(1);
                        }}
                      />
                    ) : (
                      <AdOrders view={view} open={open} filter={filter} setFilter={setFilter} />
                    ))}
                  <div className="read-time">
                    <span>
                      {range.from} – {range.to} · 上海时间
                      {view.data?.at && " · " + timestamp(view.data.at) + " 读取"}
                      {view.data?.offyState === "projection" && " · OFFY 仅核对已验证结账记录"}
                    </span>
                    <button className="link" disabled={view.busy} onClick={view.load}>
                      {view.busy ? "读取中…" : "刷新数据"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <MetaDiagnostics key={tab} view={tab === 2 ? "funnel" : "health"}>
                {tab === 3 && (
                  <div className="meta-dashboard">
                    <section className="meta-viz-panel ad-comparison">
                      <h3>广告链接核对</h3>
                      <p>
                        {range.from} – {range.to} 投放报表 · 当前素材配置
                      </p>
                      <LinkAudit
                        report={view.report}
                        automatic={view.manual ? null : view.data?.links}
                        state={view.data?.linkState}
                      />
                    </section>
                  </div>
                )}
              </MetaDiagnostics>
            )}
          </div>
          {tab < 2 && (
            <div className="meta-dashboard">
              <details className="meta-viz-panel ad-comparison ad-advanced">
                <summary>数据来源与高级核对</summary>
                {view.advanced}
                {onConnection && (
                  <button className="text-button" onClick={onConnection}>
                    连接状态 ↗
                  </button>
                )}
              </details>
            </div>
          )}
        </>
      )}
    </ComparisonPanel>
  );
}
