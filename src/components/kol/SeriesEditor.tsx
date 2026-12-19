"use client";
import { useEffect, useState, useRef } from "react";
import {
  defaults,
  reconcile,
  same,
  visible,
  type SeriesCatalog,
  type SeriesMarket,
  type SeriesRow,
  type SeriesVersion,
} from "@/lib/catalog/series-navigation";
import { Icon } from "./product-priority/Controls";
import { Actions, Tool, Photo, Confirmation, OrderRows, type Question } from "./series/Controls";
import { Preview } from "./series/Preview";
import { SeriesProductEditor } from "./series/SeriesProductEditor";
import "./series/series.css";
import "./series/products.css";

type Props = {
  request: (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>;
  account: string;
  siteUrl: string;
  onSessionExpired: () => void;
  onLogout?: () => void;
};
type Draft = { revision: number; rows: SeriesRow[] };
function readDraft(key: string, catalog: SeriesCatalog): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      d?.revision === catalog.revision &&
      Array.isArray(d.rows) &&
      d.rows.every((r: SeriesRow) => typeof r?.id === "string" && typeof r.visible === "boolean")
    ) {
      const rows: SeriesRow[] = d.rows.map(({ id, visible }: SeriesRow) => ({ id, visible }));
      return { revision: d.revision, rows: reconcile(rows, catalog.pool) };
    }
  } catch {
    /* Private tabs can disable storage. */
  }
  return { revision: catalog.revision, rows: catalog.live };
}
function describe(data: SeriesCatalog, draft: SeriesRow[]) {
  const changes: string[] = [];
  for (const c of data.pool) {
    const from = data.live.find((r) => r.id === c.id),
      to = draft.find((r) => r.id === c.id);
    if (!from && to) changes.push((to.visible ? "启用 " : "加入并隐藏 ") + c.name);
    else if (from && !to) changes.push("移回待启用 · " + c.name);
    else if (from?.visible !== to?.visible)
      changes.push((to?.visible ? "显示 " : "隐藏 ") + c.name);
  }
  const shared = (a: SeriesRow[], b: SeriesRow[]) =>
    a
      .filter((r) => b.some((o) => o.id === r.id))
      .map((r) => r.id)
      .join();
  if (shared(data.live, draft) !== shared(draft, data.live)) changes.push("调整系列顺序");
  return changes;
}
export function SeriesEditor({ request, account, siteUrl, onSessionExpired, onLogout }: Props) {
  const key = "offy.series." + account;
  const [selected, select] = useState("");
  useEffect(() => {
    const sync = () => select(new URLSearchParams(location.search).get("collection") ?? "");
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function openCollection(id: string) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("collection", id);
    else url.searchParams.delete("collection");
    window.history.replaceState(null, "", url);
    select(id);
    expand(false);
    say("");
  }
  const [market, setMarket] = useState<SeriesMarket>("US");
  const [data, setData] = useState<SeriesCatalog | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [history, remember] = useState<SeriesRow[][]>([]);
  const [error, fail] = useState(""),
    [notice, say] = useState("");
  const [tick, bump] = useState(0),
    [conflict, block] = useState(false),
    [busy, wait] = useState(false);
  const [mode, compare] = useState("draft"),
    [path, go] = useState("/collections"),
    [wide, expand] = useState(false);
  const [question, ask] = useState<Question | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function notify(text: string) {
    clearTimeout(timer.current);
    say(text);
    timer.current = setTimeout(() => say(""), 2700);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const c = new AbortController();
    wait(true);
    fail("");
    request("series?market=" + market, undefined, c.signal)
      .then((result) => {
        if (c.signal.aborted) return;
        const catalog = result as SeriesCatalog;
        setDraft((prev) =>
          prev
            ? prev.revision === catalog.revision
              ? { ...prev, rows: reconcile(prev.rows, catalog.pool) }
              : prev
            : readDraft(key, catalog),
        );
        setData(catalog);
        block(false);
        remember((steps) => steps.map((step) => reconcile(step, catalog.pool)));
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        setData(null);
        expand(false);
        if (e.status === 401) onSessionExpired();
        else fail("暂时无法读取 Shopify 系列。已保留草稿，请重新读取。");
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false);
      });
    return () => c.abort();
  }, [market, tick, request, key, onSessionExpired]);
  const refresh = () => bump((n) => n + 1);
  if (!data || !draft)
    return (
      <div className="series-ui">
        <section className="loading">
          <h1>系列管理</h1>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button className="primary" onClick={refresh}>
                重新读取
              </button>
              {market !== "US" && (
                <button className="bordered" onClick={() => setMarket("US")}>
                  返回美国市场
                </button>
              )}
            </>
          ) : (
            <p role="status">正在读取 Shopify 系列…</p>
          )}
        </section>
      </div>
    );
  const { pool, live, previous } = data;
  const rows = draft.rows;
  const changed = !same(rows, live);
  const stale = conflict || draft.revision !== data.revision;
  const shown = visible(rows, pool);
  const waiting = pool.filter((c) => !rows.some((r) => r.id === c.id));
  function saveLocal(value: Draft | null) {
    try {
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
    } catch {
      notify("浏览器无法暂存草稿，请勿刷新");
    }
  }
  function edit(next: SeriesRow[], record = true) {
    if (busy || same(rows, next)) return;
    if (record) remember([...history.slice(-29), rows]);
    const value = { revision: draft!.revision, rows: next };
    setDraft(value);
    saveLocal(value);
    compare("draft");
    if (
      path.startsWith("/collections/") &&
      !pool.some((c) => "/collections/" + c.slug === path && next.some((r) => r.id === c.id))
    )
      go("/collections");
  }
  function replace(title: string, next: SeriesRow[]) {
    ask({
      title,
      detail: <p>只替换当前草稿。保存并发布后，主站才会更新。</p>,
      accept: () => {
        edit(next);
        go("/collections");
      },
    });
  }
  function reload() {
    ask({
      title: "载入最新版本？",
      detail: <p>当前草稿将被丢弃，请按最新发布版本重新调整。</p>,
      accept: () => {
        saveLocal(null);
        remember([]);
        setDraft(null);
        block(false);
        expand(false);
        go("/collections");
        refresh();
      },
    });
  }
  async function publish() {
    if (stale || busy || !changed) return;
    wait(true);
    fail("");
    try {
      const result = (await request("series", {
        revision: draft!.revision,
        rows,
      })) as SeriesVersion;
      setData({ ...data!, ...result });
      setDraft({ revision: result.revision, rows: result.live });
      remember([]);
      saveLocal(null);
      compare("live");
      notify("已发布，刷新主站即可查看");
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
  function confirmPublish() {
    ask({
      title: "发布系列设置？",
      detail: (
        <>
          <p>所有市场的系列入口将同步更新。商品、购买状态和首页轮播保持原样。</p>
          <ul>
            {describe(data!, rows).map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
          <p>发布后的商品分类</p>
          <div className="summary">{["ALL", ...shown.map((c) => c.name)].join("　/　")}</div>
        </>
      ),
      confirm: "确认发布",
      accept: publish,
    });
  }
  function preview(slug: string) {
    compare("draft");
    go("/collections/" + slug);
    if (window.matchMedia("(max-width: 1120px)").matches) expand(true);
  }
  const entry = pool.find((c) => c.id === selected && live.some((row) => row.id === c.id));
  if (entry)
    return (
      <SeriesProductEditor
        key={entry.id}
        entry={entry}
        data={data}
        storageKey={key + ".products." + entry.id}
        siteUrl={siteUrl}
        request={request}
        onSessionExpired={onSessionExpired}
        onLogout={onLogout}
        onPublished={(order) => setData({ ...data, orders: { ...data.orders, [entry.id]: order } })}
        busy={busy || data.market !== market}
        market={setMarket}
        refresh={() => {
          // Remount from the fetched revision. Only explicitly discarded drafts are cleared.
          setData(null);
          refresh();
        }}
        select={openCollection}
      />
    );
  const site = new URL("/products", siteUrl).href;
  return (
    <div className="series-ui" aria-busy={busy}>
      <div className="titlebar">
        <div className="title">
          <h1>系列管理</h1>
          <span className={"state " + (changed ? "draft" : "")}>
            {busy ? "正在同步…" : changed ? "草稿未发布" : data.revision ? "已发布" : "默认顺序"}
          </span>
        </div>
        <div className="tools" inert={busy}>
          <Tool
            label="撤销上一步"
            icon="undo"
            disabled={!history.length}
            onClick={() => {
              edit(history[history.length - 1], false);
              remember(history.slice(0, -1));
              notify("已撤销上一步");
            }}
          />
          <Actions label="更多操作">
            <button disabled={!changed} onClick={() => replace("放弃当前草稿？", live)}>
              放弃草稿
            </button>
            <button
              disabled={!previous}
              onClick={() => previous && replace("载入上一版？", previous)}
            >
              载入上一版
            </button>
            <button onClick={() => replace("恢复默认顺序与显隐？", defaults(pool))}>
              恢复默认设置
            </button>
            <button onClick={refresh}>重新读取 Shopify</button>
            {onLogout && (
              <button className="mobile-logout" onClick={onLogout}>
                退出登录
              </button>
            )}
          </Actions>
          <a href={site} target="_blank" rel="noreferrer" className="out bordered">
            打开前台 ↗
          </a>
          <button
            className="primary"
            disabled={busy || stale || !changed || data.market !== market}
            onClick={confirmPublish}
          >
            保存并发布
          </button>
        </div>
      </div>
      {(error || stale) && (
        <div className="message error" role="alert">
          {error || "其他窗口已发布新版本，请载入最新版本后重新调整。"}
          <button onClick={stale ? reload : refresh}>{stale ? "载入最新版本" : "重新读取"}</button>
        </div>
      )}
      <div className="workspace">
        <div className="edit" inert={busy || stale}>
          <section className="card">
            <div className="cardhead">
              <h2>系列排序</h2>
              <span>
                展示 {shown.length}　隐藏 {rows.length - shown.length}
              </span>
              <button className="mobilePreview" onClick={() => expand(true)}>
                <Icon name="view" />
                预览
              </button>
            </div>
            <div className="colnames">
              <span>排序</span>
              <span>系列</span>
              <span>展示</span>
              <span />
            </div>
            <OrderRows
              pool={pool}
              rows={reconcile(rows, pool)}
              edit={edit}
              preview={preview}
              sortProducts={openCollection}
              live={live}
              siteUrl={siteUrl}
              notify={notify}
            />
            <div className="hint">
              <Icon name="info" size={15} />
              <span>
                {shown.length
                  ? "隐藏仅移除系列入口，原链接和商品仍可访问。"
                  : "所有系列入口已隐藏，ALL 及原链接仍可访问。"}
              </span>
            </div>
          </section>
          <section className="card discover">
            <div className="cardhead">
              <h2>
                待启用 <em>{waiting.length}</em>
              </h2>
              <button className="sync" onClick={refresh}>
                <Icon name="refresh" size={14} />
                重新读取
              </button>
            </div>
            <p>来自 Shopify 的其他集合。手动启用后才会加入排序。</p>
            <div className="candidates">
              {waiting.map((c) => (
                <article key={c.id}>
                  <Photo src={c.cover} className="cover" siteUrl={siteUrl} />
                  <div className="who">
                    <strong>{c.name}</strong>
                    <span>{c.items.length} 款商品</span>
                  </div>
                  <button
                    className="bordered small"
                    aria-label={"启用 " + c.name}
                    onClick={() =>
                      ask({
                        title: "启用 " + c.name + "？",
                        detail: (
                          <>
                            <p>此集合将排在系列末尾，可继续调整。商品总数和商品排序保持不变。</p>
                            <div className="sample">
                              <Photo src={c.cover} width={580} siteUrl={siteUrl} />
                              <span>
                                {c.name} · {c.items.length} 款
                              </span>
                            </div>
                          </>
                        ),
                        confirm: "加入草稿",
                        accept: () => {
                          edit([...rows, { id: c.id, visible: true }]);
                          preview(c.slug);
                        },
                      })
                    }
                  >
                    <Icon name="plus" size={14} />
                    启用
                  </button>
                </article>
              ))}
              {!waiting.length && <p>所有集合均已加入排序。</p>}
            </div>
          </section>
        </div>
        <Preview
          data={data}
          rows={mode === "live" ? live : rows}
          siteUrl={siteUrl}
          market={(cc) => {
            if (!busy) setMarket(cc);
          }}
          mode={mode}
          compare={compare}
          path={path}
          go={go}
          wide={wide}
          expand={expand}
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
