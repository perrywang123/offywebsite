import { useEffect, useRef, useState, type ReactNode } from "react";
import { diagnosticLabels, explanations, linkLabels, windowLabels } from "@/lib/meta/comparison";
import { auditLabels } from "@/lib/meta/ad-links";
import { timestamp, type ComparisonView } from "./AdComparison";
import {
  amount,
  Icon,
  Money,
  num,
  shortId,
  type Open,
  type Order,
  type Line,
  type Sheet,
} from "./AdAnalysisUi";
const categories = {
  all: "全部",
  matched: "已匹配",
  conflict: "来源冲突",
  clue: "只有线索",
  unknown: "证据不足",
  unlinked: "未关联结账",
  missing: "待核对",
};
export type Category = keyof typeof categories;
function category(o: Order, view: ComparisonView): Category {
  if (o.reason === "conflict") return "conflict";
  if (view.data?.offyState === "unavailable") return "missing";
  if (o.reason === "matched") return "matched";
  if (!o.linked) return "unlinked";
  if (o.reason === "local") return "missing";
  return o.click || o.shopify || o.offy ? "clue" : "unknown";
}
function why(o: Order, view: ComparisonView) {
  if (
    o.reason === "conflict" &&
    o.shopifyFirst &&
    o.shopifyLast &&
    o.shopifyFirst !== o.shopifyLast
  )
    return "首次和末次广告不同";
  if (category(o, view) === "missing" && !view.report) return "等待广告报表";
  if (category(o, view) === "missing") return "等待 OFFY 结账记录";
  if (o.diagnostics?.includes("siteLink") && o.reason === "matched") return "Facebook 附加链接";
  return explanations[o.reason];
}
function matchedAd(o: Order, view: ComparisonView) {
  if (category(o, view) === "matched") return view.result.ads.find((a) => a.id === o.offy);
}
function findOrders(orders: Order[], view: ComparisonView, query: string) {
  const needle = query.trim().replace(/^#+/, "").toLowerCase();
  return needle
    ? orders.filter(
        (o) =>
          o.number.toLowerCase().includes(needle) ||
          matchedAd(o, view)?.name.toLowerCase().includes(needle),
      )
    : orders;
}
function Badge({ o, view }: { o: Order; view: ComparisonView }) {
  const kind = category(o, view);
  return <span className={"pill " + kind}>{categories[kind]}</span>;
}
type Props = { view: ComparisonView; open: Open };
export function AdOrders({
  view,
  open,
  filter,
  setFilter,
}: { filter: Category; setFilter: (value: Category) => void } & Props) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const { result: r, data } = view;
  if (!data?.orders) return <div className="panel quiet">暂无可核对的 Shopify 订单数据。</div>;
  const groups = Object.keys(categories) as Category[];
  const rows = findOrders(
    r.orders.filter((o) => filter === "all" || category(o, view) === filter),
    view,
    query,
  ).sort(
    (a, b) =>
      groups.indexOf(category(a, view)) - groups.indexOf(category(b, view)) ||
      (b.createdAt ?? 0) - (a.createdAt ?? 0),
  );
  return (
    <>
      <section className="panel reconcile">
        <div className="hrow">
          <div>
            <h2>
              Shopify 实收 <b>{r.orders.length}</b> 笔
            </h2>
            <p>
              {data.offyState === "unavailable"
                ? "OFFY 结账记录待连接"
                : r.linked +
                  " 笔关联 OFFY 结账，" +
                  (view.report ? r.matched + " 笔匹配到具体广告。" : "等待 Meta 报表。")}
            </p>
          </div>
          <div className="money">
            <Money orders={r.orders} />
          </div>
        </div>
        <div className="breakdown" aria-label="筛选归因结果">
          {groups.map((c) => {
            const count =
              c === "all"
                ? r.orders.length
                : r.orders.filter((o) => category(o, view) === c).length;
            if (!count && c !== "all" && c !== filter) return null;
            return (
              <button
                key={c}
                className={c}
                aria-pressed={filter === c}
                onClick={() => {
                  setFilter(c);
                  setQuery("");
                  setLimit(50);
                }}
              >
                {categories[c]} <b>{count}</b>
              </button>
            );
          })}
        </div>
      </section>
      <section className="panel orderpanel">
        <div className="toolbar">
          <h2>
            订单明细 <span className="hint">{rows.length} 笔</span>
          </h2>
          <label className="input">
            <Icon name="search" />
            <input
              type="search"
              aria-label="搜索订单号"
              placeholder="订单号或广告名"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(50);
              }}
            />
          </label>
        </div>
        <div className="ogrid data-head" aria-hidden>
          <span>订单 / 下单时间</span>
          <span>实收</span>
          <span>核对结果</span>
          <span>关联广告</span>
          <span>判定依据</span>
        </div>
        {rows.slice(0, limit).map((o) => (
          <button
            key={o.number}
            className="ogrid orow"
            aria-label={o.number}
            onClick={() => open({ type: "order", key: o.number })}
          >
            <span className="onum">
              {o.number}
              <small>{o.createdAt ? timestamp(o.createdAt).slice(5) : "—"}</small>
            </span>
            <span className="cash">
              <Money orders={[o]} />
            </span>
            <span className="ostatus">
              <Badge o={o} view={view} />
            </span>
            <span className="oad">{matchedAd(o, view)?.name ?? "—"}</span>
            <span className="why">{why(o, view)}</span>
            <Icon name="right" s={15} />
          </button>
        ))}
        {!rows.length && (
          <div className="quiet">
            <p>当前日期和筛选下没有找到订单。</p>
            <button
              className="secondary"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              显示本期全部订单
            </button>
          </div>
        )}
        {rows.length > limit && (
          <button className="link wide" onClick={() => setLimit(limit + 50)}>
            查看更多订单
          </button>
        )}
        <div className="panelnote">
          下单时间按上海时区显示。仅统计有收款、未取消的非测试订单。实收与退款按币种分列。
        </div>
      </section>
    </>
  );
}
function Step({
  state,
  title,
  children,
}: {
  state: "yes" | "warn" | "na";
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="step">
      <span className={"circle " + state}>
        <Icon name={state === "yes" ? "check" : state === "warn" ? "warn" : "dash"} s={15} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}
function OrderDetails({ o, open, view }: Props & { o: Order }) {
  const ad = matchedAd(o, view);
  const conflict = o.reason === "conflict";
  const missing = view.data?.offyState === "unavailable";
  return (
    <>
      <div className="focushead">
        <Badge o={o} view={view} />
        <h2>{ad?.name ?? why(o, view)}</h2>
        <p>
          {ad
            ? "计入这条广告的 OFFY 匹配订单和实收。"
            : conflict
              ? "保留全店实收，本单不分配给任一广告。"
              : "保留全店实收。缺少证据时不会推断为自然流量。"}
        </p>
      </div>
      <div className="trail">
        <Step
          state={ad ? "yes" : conflict ? "warn" : "na"}
          title={
            conflict
              ? "核对广告来源"
              : o.diagnostics?.includes("siteLink")
                ? "Facebook 附加链接"
                : "广告来源"
          }
        >
          {o.shopifyFirst || o.shopifyLast ? (
            <>
              {"Shopify 首次 " + shortId(o.shopifyFirst) + " · 末次 " + shortId(o.shopifyLast)}
              <br />
            </>
          ) : null}
          {o.paidClicks && (
            <>
              OFFY 首次 {shortId(o.paidClicks.first.id)} · 末次 {shortId(o.paidClicks.last.id)}
              <br />
            </>
          )}
          {ad
            ? "已核对付费标记、广告编号与同次点击标记。"
            : missing && !conflict
              ? "OFFY 结账证据当前不可用，暂不判断来源。"
              : explanations[o.reason]}
          {o.diagnostics
            ?.filter((d) => d !== "siteLink")
            .map((d) => (
              <span key={d}> · {diagnosticLabels[d]}</span>
            ))}
        </Step>
        <Step state={o.linked && !missing ? "yes" : "na"} title="OFFY 结账">
          {missing ? (
            "暂未连接"
          ) : (
            <>
              {o.linkState ? linkLabels[o.linkState] : o.linked ? "已关联" : "尚未关联"}
              {o.offy && " · 广告 " + shortId(o.offy)}
              {o.checkoutClick && " · 有点击标记"}
            </>
          )}
        </Step>
        <Step state="yes" title="Shopify 已收款">
          {o.createdAt && timestamp(o.createdAt) + " 下单 · "}
          <Money orders={[o]} />
          {o.refunded === 0 && " · 核对时无退款"}
        </Step>
      </div>
      {ad && (
        <>
          <p className="sidefoot">
            {windowLabels[o.window]}
            {o.window === "undated" && "。仅确认编号匹配，无法确定点击后 7 天内是否成交。"}{" "}
          </p>
          <button className="primary wide" onClick={() => open({ type: "ad", key: ad.id })}>
            查看对应广告
            <Icon name="arrow" />
          </button>
        </>
      )}
    </>
  );
}
function MiniOrder({ o, open, view }: Props & { o: Order }) {
  return (
    <button className="sr" onClick={() => open({ type: "order", key: o.number })}>
      <span>
        {o.number}{" "}
        <span>
          {o.currency} {amount(o.paid, o.currency)}
        </span>
        <small>{matchedAd(o, view)?.name ?? why(o, view)}</small>
      </span>
      <Badge o={o} view={view} />
      <Icon name="right" s={14} />
    </button>
  );
}
function AdDetails({ a, view, open }: Props & { a: Line }) {
  const linked = view.data?.offyState !== "unavailable" && view.data?.orders;
  const orders = linked
    ? view.result.orders.filter((o) => o.reason === "matched" && o.offy === a.id)
    : [];
  const link = view.manual ? null : view.data?.links?.find((item) => item.id === a.id);
  return (
    <>
      <div className="focushead">
        <small>广告 {shortId(a.id)}</small>
        <h2>{a.name}</h2>
      </div>
      <div className="duo">
        <div>
          <small>广告花费 · {view.report?.currency}</small>
          <strong>{view.report ? amount(a.spend, view.report.currency) : "—"}</strong>
        </div>
        <div>
          <small>链接点击</small>
          <strong>{num(a.clicks)}</strong>
        </div>
        <div>
          <small>Meta 购买 · 原设置</small>
          <strong>{a.purchases}</strong>
        </div>
        <div>
          <small>7 天点击购买</small>
          <strong>{num(a.click7)}</strong>
        </div>
      </div>
      <div className="subhead">
        <h3>OFFY 匹配 {linked ? orders.length : "—"} 笔</h3>
        <Money orders={orders} />
      </div>
      {orders.map((o) => (
        <MiniOrder key={o.number} o={o} open={open} view={view} />
      ))}
      {!orders.length && <p>{linked ? "本期没有可确认的匹配订单。" : "订单关联证据未就绪。"}</p>}
      <div className="sidefoot">
        <h3>当前投放链接</h3>
        <p>
          {link
            ? auditLabels[link.status] + " · " + link.destinations + " 个目标地址"
            : "暂无可核对的链接"}
          {link?.missing.length ? " · 缺少 " + link.missing.join("、") : ""}
        </p>
        <p>当前配置仅供排查，历史订单按当时记录核对。</p>
      </div>
    </>
  );
}
function Search({ open, view }: Props) {
  const [query, setQuery] = useState("");
  const rows = findOrders(view.result.orders, view, query);
  return (
    <>
      <label className="input finder">
        <Icon name="search" />
        <input
          aria-label="查找订单"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="订单号或广告名"
        />
      </label>
      <p>当前时段 · {view.data?.orders ? rows.length + " 笔订单" : "订单数据未就绪"}</p>
      {rows.slice(0, 30).map((o) => (
        <MiniOrder key={o.number} o={o} open={open} view={view} />
      ))}
      {rows.length > 30 && <small>仅展示前 30 笔，可继续输入单号筛选。</small>}
      {!rows.length && view.data?.orders && <p>本期未找到订单，请在投放效果页调整日期。</p>}
    </>
  );
}
function Notes() {
  return (
    <div className="notes">
      <h3>Meta 投放</h3>
      <p>
        按转化发生时间统计，默认沿用广告组归因设置。切换到 7 天点击只看 Meta
        返回的明细。部分广告缺数据时仅展示已知小计。
      </p>
      <h3>OFFY 订单匹配</h3>
      <p>
        已验证的结账关联、同次点击、付费标记与报表广告编号一致时才计入。点击标记本身不能证明来自某条广告。首次与末次广告冲突的订单单列。
      </p>
      <h3>Shopify 实收</h3>
      <p>
        按上海日期筛选已收款且未取消的非测试订单，每单只计一次。实收和退款分币种列出。Meta
        报告为汇总，无法逐单证明平台归因。
      </p>
      <h3>追踪范围</h3>
      <p>漏斗按自身筛选范围统计，主站回执看全站近 24 小时。Meta 覆盖、去重键与订单证据分别核对。</p>
    </div>
  );
}
export function AdSheet({
  entry,
  view,
  open,
  back,
  close,
}: Props & { entry: Sheet; back?: () => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    const d = ref.current!;
    d.scrollTop = 0;
    d.querySelector<HTMLElement>(entry.type === "search" ? "input" : "[data-close]")?.focus({
      preventScroll: true,
    });
  }, [entry]);
  const order =
    entry.type === "order" ? view.result.orders.find((o) => o.number === entry.key) : undefined;
  const ad = entry.type === "ad" ? view.result.ads.find((a) => a.id === entry.key) : undefined;
  return (
    <dialog
      ref={ref}
      aria-labelledby="ad-sheet-heading"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dtop">
        {back && (
          <button aria-label="返回" onClick={back}>
            <Icon name="left" />
          </button>
        )}
        <h2 id="ad-sheet-heading">
          {order
            ? "订单 " + order.number
            : entry.type === "guide"
              ? "数据说明"
              : entry.type === "search"
                ? "查订单"
                : "广告详情"}
        </h2>
        <button aria-label="关闭详情" data-close onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      <div className="dbody">
        {entry.type === "search" ? (
          <Search view={view} open={open} />
        ) : entry.type === "guide" ? (
          <Notes />
        ) : order ? (
          <OrderDetails o={order} view={view} open={open} />
        ) : ad ? (
          <AdDetails a={ad} view={view} open={open} />
        ) : (
          <p>本期数据已更新，请重新选择。</p>
        )}
      </div>
    </dialog>
  );
}
