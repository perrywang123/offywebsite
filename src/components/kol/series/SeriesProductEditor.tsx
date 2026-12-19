import { useEffect, useState, useRef } from "react";
import { move } from "@/lib/catalog/product-priority";
import {
  arrangeSeries,
  emptyOrder,
  isSold,
  members,
  mergeSlots,
  previewOrder,
  type OrderDraft,
  type OrderVersion,
} from "@/lib/catalog/series-product-order";
import {
  seriesMarkets,
  type SeriesEntry,
  type SeriesCatalog,
  type SeriesMarket,
} from "@/lib/catalog/series-navigation";
import { Icon } from "../product-priority/Controls";
import { Actions, Confirmation, Photo, Tool, two, useOrdering, type Question } from "./Controls";
import { Preview } from "./Preview";

type Props = {
  data: SeriesCatalog;
  entry: SeriesEntry;
  siteUrl: string;
  storageKey: string;
  busy: boolean;
  market: (cc: SeriesMarket) => void;
  refresh: () => void;
  select: (id: string) => void;
  onSessionExpired: () => void;
  onLogout?: () => void;
  request: (path: string, body?: unknown) => Promise<unknown>;
  onPublished: (order: OrderVersion) => void;
};
const labels = {
  pre: "Pre-order",
  sale: "In stock",
  sold: "Sold out",
  hold: "Sold out",
  soon: "Coming soon",
};
const base = (order: OrderVersion): OrderDraft => ({
  revision: order.revision,
  ids: order.live,
  sources: {},
});
function readDraft(key: string, order: OrderVersion): OrderDraft {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      d?.revision === order.revision &&
      Array.isArray(d.ids) &&
      d.ids.every((id: unknown) => typeof id === "string" && /^[1-9]\d{0,23}$/.test(id)) &&
      new Set(d.ids).size === d.ids.length &&
      d.sources &&
      typeof d.sources === "object"
    )
      return d;
  } catch {
    /* Browser storage can be disabled. */
  }
  return base(order);
}
const rank = (i: number) => (i < 0 ? "—" : two(i + 1));

export function SeriesProductEditor({
  data,
  entry,
  siteUrl,
  storageKey,
  market,
  busy,
  select,
  request,
  refresh,
  onPublished,
  onSessionExpired,
  onLogout,
}: Props) {
  const order = data.orders?.[entry.id] ?? emptyOrder;
  const [draft, setDraft] = useState(() => readDraft(storageKey, order));
  const [history, remember] = useState<OrderDraft[]>([]);
  const [chosen, choose] = useState(""),
    [search, filter] = useState(""),
    [sim, simulate] = useState("");
  const [mode, compare] = useState("draft"),
    [wide, expand] = useState(false);
  const collection = "/collections/" + entry.slug;
  const [path, go] = useState(collection);
  const [saving, wait] = useState(false),
    [error, fail] = useState(""),
    [conflict, block] = useState(false);
  const [question, ask] = useState<Question | null>(null);
  const [notice, say] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function notify(message: string) {
    clearTimeout(timer.current);
    say(message);
    timer.current = setTimeout(() => say(""), 2700);
  }
  const changed = draft.ids.join() !== order.live.join();
  const stale = conflict || draft.revision !== order.revision;
  const locked = saving || busy;
  const rows = arrangeSeries(members(data, entry), draft.ids, (p) => p, undefined, true);
  const invalid = rows.some((p) => !p.id) || rows.length > 999;
  const query = search.trim().toLowerCase();
  const matches = rows
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => (p.title + " " + p.handle).toLowerCase().includes(query));
  const selected = matches.find(({ p }) => p.id === chosen)?.p ?? matches[0]?.p;
  const focus = query || chosen ? selected?.id : undefined;
  const simulated = rows.some((p) => p.id === sim && !isSold(p)) ? sim : "";
  const displayed = previewOrder(data, entry, draft.ids, simulated);
  const positions = new Map(displayed.map((p, i) => [p.id, i]));
  const before = previewOrder(data, entry).findIndex((p) => p.id === selected?.id);
  const after = positions.get(selected?.id) ?? -1;
  const globalRank = data.products.findIndex((p) => p.id === selected?.id);
  const homeRank = data.products.filter((p) => !p.merch).findIndex((p) => p.id === selected?.id);
  function store(next: OrderDraft | null) {
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
    } catch {
      notify("浏览器无法暂存草稿，请勿刷新");
    }
  }
  function edit(next: OrderDraft, record = true) {
    if (locked || stale || next.ids.join() === draft.ids.join()) return;
    if (record) remember([...history.slice(-29), draft]);
    setDraft(next);
    store(next.ids.join() === order.live.join() ? null : next);
    fail("");
    compare("draft");
    go(collection);
    filter("");
  }
  function shift(id: string, n: number) {
    if (locked || stale || invalid) return;
    const ids = rows.map((p) => p.id);
    const next = move(ids, id, n);
    if (next.join() === ids.join()) return;
    const sources = { ...draft.sources };
    for (const key of ids) sources[key] = data.market;
    choose(id);
    edit({ ...draft, ids: mergeSlots(draft.ids, next), sources });
    if (n === 1) list.current?.closest(".series-ui")?.scrollIntoView?.({ block: "start" });
  }
  const { list, placement, controls } = useOrdering(rows.length, shift, notify);
  function replace(title: string, ids: string[]) {
    ask({
      title,
      detail: <p>只替换当前系列的草稿。确认发布后主站才会更新。</p>,
      accept: () => {
        simulate("");
        choose("");
        edit({ ...base(order), ids });
      },
    });
  }
  function locate(id: string, to = collection, open = true) {
    choose(id);
    compare("draft");
    go(to);
    if (open && window.matchMedia?.("(max-width: 1120px)").matches) expand(true);
  }
  function testSold(id: string) {
    const clear = id === simulated;
    simulate(clear ? "" : id);
    locate(id);
  }
  function reload() {
    ask({
      title: "载入最新版本？",
      detail: <p>丢弃当前系列的草稿，重新读取最新顺序。</p>,
      accept: () => {
        store(null);
        remember([]);
        block(false);
        fail("");
        setDraft(base(order));
        refresh();
      },
    });
  }
  async function publish() {
    if (!changed || stale || locked || invalid) return;
    wait(true);
    fail("");
    try {
      const result = (await request("series/products", {
        collectionId: entry.id,
        market: data.market,
        ...draft,
      })) as OrderVersion;
      onPublished(result);
      setDraft(base(result));
      remember([]);
      store(null);
      simulate("");
      filter("");
      compare("live");
      go(collection);
      notify("已发布，刷新系列页即可查看");
    } catch (e) {
      const err = e as { status?: number; message?: string };
      if (err.status === 401) onSessionExpired();
      else {
        if (err.status === 409) block(true);
        fail(err.message || "发布失败，请重试。");
      }
    } finally {
      wait(false);
    }
  }
  function confirm() {
    const next = previewOrder(data, entry, draft.ids);
    const current = previewOrder(data, entry);
    ask({
      title: "发布本系列商品排序？",
      detail: (
        <>
          <p>
            {entry.name} · 当前市场有 {next.filter((p, n) => p.id !== current[n]?.id).length}{" "}
            款商品的展示位置变动。
          </p>
          <div className="summary">
            {next.slice(0, 3).map((p, n) => (
              <div key={p.id}>
                {two(n + 1)}　{p.title}
              </div>
            ))}
          </div>
          <p>
            所有市场共用本系列顺序，系列页和同系列推荐将同步更新。All
            Products、首页圆图及其他系列保持原样。{simulated && "模拟售罄不会发布。"}
          </p>
        </>
      ),
      confirm: "确认发布",
      accept: publish,
    });
  }
  return (
    <div className="series-ui product-order" aria-busy={locked}>
      <button className="to-series" disabled={locked} onClick={() => select("")}>
        <Icon name="left" size={15} />
        系列管理
      </button>
      <div className="titlebar">
        <div className="title">
          <h1>系列内商品排序</h1>
          <span className={"state " + (changed ? "draft" : "")}>
            {locked
              ? "正在同步…"
              : changed
                ? "草稿未发布"
                : order.live.length
                  ? "已发布"
                  : "Shopify 默认"}
          </span>
        </div>
        <div className="tools" inert={locked}>
          <Tool
            label="撤销上一步"
            icon="undo"
            disabled={!history.length || stale}
            onClick={() => {
              edit(history[history.length - 1], false);
              remember(history.slice(0, -1));
              simulate("");
              notify("已撤销上一步");
            }}
          />
          <Actions label="更多操作">
            <button
              disabled={!changed || stale}
              onClick={() => replace("放弃当前草稿？", order.live)}
            >
              放弃草稿
            </button>
            <button
              disabled={!order.previous || stale}
              onClick={() => order.previous && replace("载入上一版？", order.previous)}
            >
              载入上一版
            </button>
            <button
              disabled={!draft.ids.length || stale}
              onClick={() => replace("恢复 Shopify 默认顺序？", [])}
            >
              恢复 Shopify 顺序
            </button>
            <button onClick={refresh}>重新读取 Shopify</button>
            {onLogout && (
              <button className="mobile-logout" onClick={onLogout}>
                退出登录
              </button>
            )}
          </Actions>
          <a
            className="out bordered"
            target="_blank"
            rel="noreferrer"
            href={new URL(collection, siteUrl).href}
          >
            打开前台 ↗
          </a>
          <button
            className="primary"
            disabled={!changed || stale || locked || invalid}
            onClick={confirm}
          >
            保存并发布
          </button>
        </div>
      </div>
      {(stale || error || invalid) && (
        <div className="message error" role="alert">
          {error ||
            (stale
              ? "此系列有新版本，请载入后重新调整。"
              : "商品 ID 缺失或超过 999 款，无法安全排序。")}
          <button onClick={stale ? reload : refresh}>{stale ? "载入最新版本" : "重新读取"}</button>
        </div>
      )}
      <div className="workspace">
        <div className="edit" inert={locked || stale}>
          <section className="card">
            <div className="seriespick">
              <Photo src={entry.cover} siteUrl={siteUrl} />
              <div className="picked">
                <label>
                  <select
                    aria-label="选择系列"
                    value={entry.id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {data.live.map((r) => {
                      const s = data.pool.find((p) => p.id === r.id);
                      return (
                        s && (
                          <option key={r.id} value={r.id}>
                            {s.name}
                            {!r.visible ? " · 已隐藏" : ""}
                          </option>
                        )
                      );
                    })}
                  </select>
                  <Icon name="down" size={16} />
                </label>
                <p>
                  {rows.length} 款商品 · {seriesMarkets[data.market]}市场 · 售罄自动排到最后
                </p>
              </div>
              <button className="mobilePreview" onClick={() => expand(true)}>
                <Icon name="view" />
                预览
              </button>
            </div>
            {selected && (
              <div className="compare">
                <div className="target">
                  <Photo siteUrl={siteUrl} src={selected.photo} />
                  <div>
                    <small>排名对照</small>
                    <strong title={selected.title}>{selected.title}</strong>
                  </div>
                </div>
                <button onClick={() => locate(selected.id)}>
                  <span>本系列</span>
                  <b>
                    {rank(before)}
                    {before !== after && (
                      <>
                        <Icon name="arrow" size={15} />
                        <mark>{rank(after)}</mark>
                      </>
                    )}
                  </b>
                </button>
                <button onClick={() => locate(selected.id, "/products")}>
                  <span>All Products</span>
                  <b>{rank(globalRank)}</b>
                </button>
                <button onClick={() => locate(selected.id, "/")} disabled={homeRank < 0}>
                  <span>首页圆图</span>
                  <b>{rank(homeRank)}</b>
                </button>
              </div>
            )}
            <div className="order-filters">
              <label className="find">
                <Icon name="search" />
                <input
                  type="search"
                  placeholder="搜索商品名或链接关键词"
                  aria-label="搜索商品"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
              </label>
              {selected && !isSold(selected) && (
                <button className="simulator" onClick={() => testSold(selected.id)}>
                  {simulated === selected.id ? "取消模拟" : "模拟售罄"}
                </button>
              )}
            </div>
            {simulated && (
              <div className="simnote">
                正在模拟 {rows.find((p) => p.id === simulated)?.title} 售罄，仅草稿预览
                <button onClick={() => testSold(simulated)}>结束模拟</button>
              </div>
            )}
            <div className="lookcols">
              <span>手动位</span>
              <span>商品</span>
              <span>前台位</span>
              <span>调整顺序</span>
            </div>
            <ol aria-label="系列内商品" ref={list} inert={invalid}>
              {matches.map(({ p, i }) => {
                const n = i + 1,
                  last = n === rows.length;
                return (
                  <li
                    key={p.id || p.handle}
                    className={`look ${focus === p.id ? "selected" : ""} ${placement(p.id, i)}`}
                  >
                    {controls(p.id, p.title, i, true, !!query)}
                    <button
                      className="identity"
                      onClick={() => locate(p.id)}
                      aria-pressed={focus === p.id}
                    >
                      <Photo siteUrl={siteUrl} src={p.photo} width={160} />
                      <span className="who">
                        <strong>{p.title}</strong>
                        <span>
                          {p.price}{" "}
                          <em className={simulated === p.id ? "sim" : p.status}>
                            {simulated === p.id ? "模拟售罄" : labels[p.status]}
                          </em>
                        </span>
                      </span>
                    </button>
                    <div className="result">
                      {isSold(p) || simulated === p.id ? "↓ " : ""}
                      {rank(positions.get(p.id) ?? -1)}
                    </div>
                    <div className="rowtools">
                      <button
                        className="pin"
                        disabled={!i}
                        aria-label={"置顶 " + p.title}
                        onClick={() => shift(p.id, 1)}
                      >
                        置顶
                      </button>
                      <Tool
                        label={"上移 " + p.title}
                        icon="down"
                        className="tool rise"
                        disabled={!i}
                        onClick={() => shift(p.id, n - 1)}
                      />
                      <Tool
                        label={"下移 " + p.title}
                        icon="down"
                        disabled={last}
                        onClick={() => shift(p.id, n + 1)}
                      />
                      <Actions label={p.title + " 更多操作"}>
                        <button disabled={!i} onClick={() => shift(p.id, n - 1)}>
                          上移
                        </button>
                        <button disabled={last} onClick={() => shift(p.id, n + 1)}>
                          下移
                        </button>
                        <button disabled={last} onClick={() => shift(p.id, rows.length)}>
                          置底
                        </button>
                        <button
                          onClick={() =>
                            locate(
                              p.id,
                              "/products/" + p.handle + "?series=" + encodeURIComponent(entry.slug),
                            )
                          }
                        >
                          查看同系列推荐
                        </button>
                        {!isSold(p) && (
                          <button onClick={() => testSold(p.id)}>
                            {simulated === p.id ? "取消模拟" : "模拟售罄"}
                          </button>
                        )}
                      </Actions>
                    </div>
                  </li>
                );
              })}
              {!matches.length && (
                <li className="empty">{query ? "没有匹配的商品" : "当前市场没有该系列的商品"}</li>
              )}
            </ol>
            <div className="hint">
              <Icon name="info" size={15} />
              {query
                ? "搜索时可填写名次或置顶，清空搜索后可拖动。"
                : "拖动手柄或填写名次。售罄时保留手动位，补货后自动恢复。"}
            </div>
          </section>
        </div>
        <Preview
          data={data}
          rows={data.live}
          siteUrl={siteUrl}
          market={(cc) => {
            if (!locked) {
              simulate("");
              choose("");
              filter("");
              market(cc);
            }
          }}
          mode={mode}
          compare={compare}
          path={path}
          go={go}
          wide={wide}
          expand={expand}
          sorting={{
            entry,
            ids: draft.ids,
            simulate: simulated || undefined,
            focus,
          }}
        />
      </div>
      {question && <Confirmation question={question} close={() => ask(null)} />}
      {notice && (
        <div role="status" className="series-toast on">
          {notice}
        </div>
      )}
    </div>
  );
}
