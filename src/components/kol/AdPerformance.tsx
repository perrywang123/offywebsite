import { useState } from "react";
import type { ComparisonView } from "./AdComparison";
import { amount, Icon, Money, num, Seg, Stat, totals, type Order, type Open } from "./AdAnalysisUi";

export function AdPerformance({
  view,
  open,
  goOrders,
  previous,
}: {
  view: ComparisonView;
  open: Open;
  goOrders: (filter: "all" | "matched" | "conflict") => void;
  previous: () => void;
}) {
  const [seven, setSeven] = useState(false);
  const [matchesOnly, setMatchesOnly] = useState(false);
  const { result: r, data, report } = view;
  const known = !!(data?.orders && data.offyState !== "unavailable" && report);
  const verified = known ? r.orders.filter((o) => o.reason === "matched") : [];
  const byAd = new Map<string, Order[]>();
  for (const o of verified) {
    if (!o.offy) continue;
    const orders = byAd.get(o.offy) ?? [];
    orders.push(o);
    byAd.set(o.offy, orders);
  }
  const conflicts =
    data?.offyState === "unavailable" ? [] : r.orders.filter((o) => o.reason === "conflict");
  const sums = totals(verified);
  const active = r.ads
    .filter((a) => a.spend || a.matched || a.purchases || a.click7)
    .sort((a, b) => b.spend - a.spend);
  const matchedAds = active.filter((a) => a.matched);
  const rows = matchesOnly && known ? matchedAds : active;
  const partial = seven && r.clickRows > 0 && r.clickRows !== r.ads.length;
  const currency = report?.currency;
  const metric = report?.website === false ? "购买" : "网站购买";
  const purchases = seven ? r.reportedClicks7 : r.total?.purchases;
  const single = sums.length === 1 ? sums[0] : undefined;
  return (
    <>
      <div className="ledger panel">
        <section className="half">
          <div className="hrow">
            <h2>Meta 投放</h2>
            <Seg
              label="Meta 网站购买口径"
              options={["原设置", "7 天点击"]}
              active={seven}
              choose={setSeven}
            />
          </div>
          <div className="twostats">
            <Stat
              title="广告花费"
              unit={currency}
              note={report ? r.ads.filter((a) => a.spend > 0).length + " 条广告有花费" : "等待报表"}
            >
              {r.total && currency ? amount(r.total.spend, currency) : "—"}
            </Stat>
            <Stat
              title={metric + (partial ? " · 已知小计" : "")}
              unit={purchases != null ? "次" : undefined}
              note={
                !seven
                  ? "按广告组归因设置"
                  : r.clickRows
                    ? partial
                      ? r.clickRows + " 条广告可核对"
                      : r.ads.filter((a) => (a.click7 ?? 0) > 0).length + " 条广告有点击归因购买"
                    : "未返回此明细"
              }
            >
              {num(purchases)}
            </Stat>
          </div>
        </section>
        <section className="half evidence">
          <div className="hrow">
            <h2>OFFY 订单匹配</h2>
            <button className="link" onClick={() => goOrders(verified.length ? "matched" : "all")}>
              {verified.length ? "看 " + verified.length + " 笔订单" : "看全部订单"}
              <Icon name="arrow" s={16} />
            </button>
          </div>
          <div className="twostats">
            <Stat
              title="匹配到具体广告"
              unit={known ? "笔" : undefined}
              green
              note={data?.orders ? "全店实收 " + r.orders.length + " 笔" : "订单待核对"}
            >
              <span data-testid="matched-orders">{known ? r.matched : "—"}</span>
            </Stat>
            <Stat
              title="匹配订单实收"
              green
              unit={single?.currency}
              note={
                !known
                  ? "等待三方数据"
                  : !verified.length
                    ? "本期没有匹配订单"
                    : sums.some((s) => s.refunded)
                      ? "退款见订单归因"
                      : "核对时无退款"
              }
            >
              {single ? amount(single.paid, single.currency) : <Money orders={verified} />}
            </Stat>
          </div>
        </section>
      </div>
      <div className="under">
        <span>
          <Icon name="info" s={15} />
          {seven
            ? "只切换 Meta 的购买口径。OFFY 按编号匹配，缺点击时间时无法确认 7 天归因。"
            : "Meta 未提供订单号，两边的差值不能当作漏单数。"}
        </span>
        {!!conflicts.length && (
          <button
            className="link warning"
            onClick={() =>
              conflicts.length === 1
                ? open({ type: "order", key: conflicts[0].number })
                : goOrders("conflict")
            }
          >
            {conflicts.length === 1 ? conflicts[0].number : conflicts.length + " 笔"}{" "}
            来源冲突，已排除
            <Icon name="right" s={15} />
          </button>
        )}
      </div>
      {r.total?.spend === 0 && (
        <section className="panel quiet">
          <h2>本期无花费</h2>
          <p>已读取 Meta 报表。可以查看本期 Shopify 订单，或切换投放时段。</p>
          <div className="actions">
            <button className="primary" onClick={previous}>
              查看上周
            </button>
            <button className="secondary" onClick={() => goOrders("all")}>
              看本期订单
            </button>
          </div>
        </section>
      )}
      {report && r.total && active.length > 0 && (
        <section className="panel data-panel">
          <div className="toolbar">
            <div className="tablelabel">
              <h2>广告明细</h2>
              <span className="muted">
                {num(r.total.impressions)} 次展示 · {num(r.total.clicks)} 次链接点击
              </span>
            </div>
            {known && (
              <Seg
                label="筛选广告"
                active={matchesOnly}
                choose={setMatchesOnly}
                options={["有花费或订单 " + active.length, "已匹配 " + matchedAds.length]}
              />
            )}
          </div>
          <div role="table" aria-label="广告明细">
            <div role="row" className="data-head agrid">
              {[
                "广告名称",
                "花费 · " + currency + " ↓",
                "链接点击",
                seven ? "7 天购买" : "Meta 购买",
                "匹配笔数",
                "实收",
                "Shopify 订单号",
                "",
              ].map((t, i) => (
                <span role="columnheader" className={i === 5 ? "income" : undefined} key={i}>
                  {t}
                </span>
              ))}
            </div>
            <ul className="adlist" role="rowgroup">
              {rows.map((a) => {
                const orders = byAd.get(a.id) ?? [];
                return (
                  <li key={a.id} role="row" className="agrid">
                    <div role="cell">
                      <button className="titlebtn" onClick={() => open({ type: "ad", key: a.id })}>
                        {a.name}
                        <Icon name="right" s={15} />
                      </button>
                    </div>
                    <div role="cell" className="price">
                      <small>花费 {currency}</small>
                      <span className="track">
                        <i
                          style={{ width: (100 * a.spend) / Math.max(1, active[0].spend) + "%" }}
                        />
                      </span>
                      {amount(a.spend, report.currency)}
                    </div>
                    <div role="cell" className="numeric">
                      <small>链接点击</small>
                      {num(a.clicks)}
                    </div>
                    <div role="cell" className="numeric">
                      <small>{seven ? "7 天购买" : "Meta 购买"}</small>
                      {num(seven ? a.click7 : a.purchases)}
                    </div>
                    <div role="cell" className={"numeric" + (orders.length ? " ok" : "")}>
                      <small>匹配笔数</small>
                      {known ? orders.length : "—"}
                    </div>
                    <div role="cell" className="income">
                      {orders.length ? (
                        <>
                          <small>实收</small>
                          <Money orders={orders} />
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </div>
                    <div role="cell" className="numbers">
                      {orders.map((o) => (
                        <button
                          className="olink"
                          key={o.number}
                          onClick={() => open({ type: "order", key: o.number })}
                        >
                          {o.number}
                        </button>
                      ))}
                      {!orders.length && <span className="muted">—</span>}
                    </div>
                    <span role="cell" className="chev">
                      <Icon name="right" s={15} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="panelnote">
            {rows.length
              ? "点广告名查看花费与链接，点订单号查看匹配依据。"
              : "本期没有匹配的广告。"}{" "}
            实收按币种分列，未扣退款。
          </div>
        </section>
      )}
    </>
  );
}
