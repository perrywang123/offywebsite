"use client";
import { useEffect, useRef, useState } from "react";
import {
  arrange,
  markets,
  move,
  reason,
  type Market,
  type PriorityCatalog,
  type PriorityEdit,
  type PriorityItem,
  type PriorityVersion,
} from "@/lib/catalog/product-priority";
import {
  Choice,
  Icon,
  tabs,
  Confirm,
  Front,
  Library,
  Peek,
  Priority,
  type Question,
  type View,
  type Mode,
  type Device,
} from "./product-priority/Controls";
import "./product-priority/priority.css";

type Props = {
  request: (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>;
  onSessionExpired: () => void;
  account: string;
  siteUrl?: string;
  onLogout?: () => void;
};

// Only unpublished IDs and their selection markets survive a refresh of this tab.
function readDraft(key: string, version: PriorityVersion): PriorityEdit {
  try {
    const saved: PriorityEdit = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      saved?.revision === version.revision &&
      Array.isArray(saved.ids) &&
      saved.ids.length <= 999 &&
      new Set(saved.ids).size === saved.ids.length &&
      saved.ids.every((id) => typeof id === "string" && /^[1-9]\d{0,23}$/.test(id)) &&
      saved.sources &&
      saved.ids.every((id) => !saved.sources[id] || Object.hasOwn(markets, saved.sources[id]))
    )
      return saved;
  } catch {
    /* Tab storage can be unavailable in private browsing. */
  }
  return { revision: version.revision, ids: version.live, sources: {} };
}

export function ProductPriorityEditor({
  request,
  onSessionExpired,
  account,
  siteUrl,
  onLogout,
}: Props) {
  const storageKey = "offy.product-priority." + account;
  const [market, setMarket] = useState<Market>("US");
  const [data, setData] = useState<PriorityCatalog | null>(null);
  const [model, setModel] = useState<PriorityEdit | null>(null);
  const [tick, bump] = useState(0),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const [sim, simulate] = useState<string[]>([]),
    [notice, say] = useState(""),
    [conflict, setConflict] = useState(false);
  const [panel, setPanel] = useState("order"),
    [question, setQuestion] = useState<Question | null>(null),
    [open, showMore] = useState(false);
  const [view, setView] = useState<View>("manage"),
    [mode, setMode] = useState<Mode>("draft"),
    [device, setDevice] = useState<Device>("desktop");
  const [byId, setById] = useState(new Map<string, string>());
  const undo = useRef<PriorityEdit[]>([]),
    moreRef = useRef<HTMLDivElement>(null),
    root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function toast(message: string) {
    say(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say(""), 2600);
  }
  useEffect(() => {
    const mq = matchMedia("(max-width: 759px)");
    const resize = () => setDevice(mq.matches ? "phone" : "desktop");
    resize();
    mq.addEventListener("change", resize);
    return () => {
      mq.removeEventListener("change", resize);
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    request("product-priority?market=" + market, undefined, c.signal)
      .then((result) => {
        if (c.signal.aborted) return;
        const catalog = result as PriorityCatalog;
        setById(
          (prev) => new Map([...prev, ...catalog.products.map((p) => [p.id, p.title] as const)]),
        );
        setModel((prev) => prev ?? readDraft(storageKey, catalog));
        setData(catalog);
      })
      .catch((e) => {
        if (c.signal.aborted) return;
        if (e.status === 401) onSessionExpired();
        else setError("暂时无法读取商品和排序，请稍后重试。");
      });
    return () => c.abort();
  }, [market, tick, request, storageKey, onSessionExpired]);
  const order = model?.ids ?? [],
    live = data?.live ?? [];
  const stale = conflict || !!(data && model && data.revision !== model.revision);
  const dirty = order.join() !== live.join();
  useEffect(() => {
    if (!model || !data || stale) return;
    try {
      if (dirty) sessionStorage.setItem(storageKey, JSON.stringify(model));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* Keep in-memory editing available. */
    }
  }, [storageKey, model, data, dirty, stale]);
  useEffect(() => {
    function close(e: PointerEvent | KeyboardEvent) {
      if (!moreRef.current?.contains(e.target as Node) || ("key" in e && e.key === "Escape"))
        showMore(false);
    }
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, []);
  function go(next: View, src: Mode = "draft") {
    setMode(src);
    setView(next);
    showMore(false);
    root.current?.scrollIntoView?.({ block: "start" });
  }
  const products = data?.market === market ? data.products : [];
  const draft = arrange(products, order, sim);
  const review = mode === "draft" ? draft : arrange(products, mode === "live" ? live : []);
  function edit(ids: string[], message?: string, sources = model?.sources) {
    if (!model || saving || order.join() === ids.join()) return;
    if (ids.length > 999) {
      toast("最多可设置 999 款主推");
      return;
    }
    undo.current = [...undo.current.slice(-29), model];
    setModel({
      ...model,
      ids,
      sources: Object.fromEntries(
        ids.filter((id) => sources?.[id]).map((id) => [id, sources![id]]),
      ),
    });
    simulate(sim.filter((id) => ids.includes(id)));
    setError("");
    if (message) toast(message);
  }
  function add(p: PriorityItem) {
    if (order.includes(p.id) || reason(p, sim)) return;
    edit([...order, p.id], p.title + " 已加入主推", { ...model?.sources, [p.id]: market });
    requestAnimationFrame(() => {
      const list = root.current?.querySelector(".ordered");
      if (list) list.scrollTop = list.scrollHeight;
    });
  }
  function remove(id: string) {
    edit(
      order.filter((i) => i !== id),
      "已移除主推",
    );
  }
  function change(id: string, n: number) {
    const updated = move(order, id, n);
    edit(updated);
    requestAnimationFrame(() => {
      const list = root.current?.querySelector<HTMLOListElement>(".ordered");
      const row = list?.children[updated.indexOf(id)] as HTMLElement | undefined;
      if (!row || !list) return;
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    });
  }
  function toggle(id: string) {
    simulate(sim.includes(id) ? sim.filter((i) => i !== id) : [...sim, id]);
  }
  function action(key: "undo" | "previous" | "discard" | "default" | "publish") {
    showMore(false);
    if (key === "undo") {
      const last = undo.current.pop();
      if (last) {
        setModel(last);
        simulate([]);
        setError("");
        toast("已撤销上一步");
      }
      return;
    }
    if (key === "previous" || key === "discard") {
      edit(
        key === "previous" ? (data?.previous ?? []) : live,
        key === "previous" ? "已载入上一版，发布后生效" : "已恢复已发布顺序",
      );
      simulate([]);
      return;
    }
    setQuestion(
      key === "default"
        ? {
            key,
            title: "恢复默认排序？",
            body: "清空草稿中的主推商品，发布前可撤销。",
            confirm: "清空主推",
          }
        : {
            key,
            title: "发布商品排序？",
            body:
              (order.length
                ? "将发布 " +
                  order.length +
                  " 款主推商品，当前市场生效 " +
                  draft.active.length +
                  " 款。"
                : "将恢复默认商品顺序。") +
              "首页圆图和全部商品页会同步更新，所有市场共用这份排序。",
            confirm: "确认发布",
          },
    );
  }
  async function decide(ok: boolean) {
    setQuestion(null);
    if (!ok || !question || !model || !data || saving || stale) return;
    if (question.key === "default") {
      edit([]);
      simulate([]);
      return;
    }
    if (sim.length) return;
    setSaving(true);
    setError("");
    try {
      const { ids, sources, revision } = model;
      const next = (await request("product-priority", {
        ids,
        sources,
        revision,
      })) as PriorityVersion;
      undo.current = [];
      setModel({ revision: next.revision, ids: next.live, sources: {} });
      setData({ ...data, ...next });
      toast("排序已发布，首页圆图和全部商品页已同步");
      go("home", "live");
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401) onSessionExpired();
      else if (status === 409) setConflict(true);
      else setError((e as Error).message || "发布失败，草稿已保留");
    } finally {
      setSaving(false);
    }
  }
  function reload() {
    setConflict(false);
    setModel(null);
    setData(null);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
    undo.current = [];
    simulate([]);
    go("manage");
    bump((x) => x + 1);
  }
  function pick() {
    setPanel("library");
    requestAnimationFrame(() =>
      root.current?.querySelector<HTMLInputElement>(".prio-search input")?.focus(),
    );
  }
  return (
    <div ref={root} className="priority-ui" aria-busy={saving}>
      <div inert={saving}>
        <header className="mast">
          <nav aria-label="商品排序与预览">
            {tabs.map(([key, label, icon]) => (
              <button
                key={key}
                aria-current={view === key ? "page" : undefined}
                onClick={() => go(key, view !== "manage" ? mode : "draft")}
              >
                <Icon name={icon} size={16} />
                {label}
              </button>
            ))}
          </nav>
          <div className="destinations">
            {siteUrl && (
              <>
                <a target="_blank" rel="noreferrer" href={siteUrl}>
                  打开首页 ↗
                </a>
                <a
                  className="store-products"
                  target="_blank"
                  rel="noreferrer"
                  href={new URL("/products", siteUrl).href}
                >
                  商品页 ↗
                </a>
              </>
            )}
            {onLogout && (
              <button className="mobile-logout" onClick={onLogout}>
                退出登录
              </button>
            )}
          </div>
          <div className="tools">
            <Choice
              label="预览市场"
              icon="globe"
              value={market}
              choices={markets}
              change={(v) => {
                setMarket(v as Market);
                showMore(false);
                simulate([]);
              }}
            />
            <button
              className="bare"
              title="重新读取 Shopify 商品"
              aria-label="刷新商品"
              onClick={() => bump((x) => x + 1)}
            >
              <Icon name="refresh" size={18} />
            </button>
          </div>
        </header>
        {stale && (
          <div className="conflict" role="alert">
            其他窗口已更新排序，当前草稿未发布。载入最新版本会放弃当前修改。
            <button onClick={reload}>载入最新版本</button>
          </div>
        )}
        {sim.length > 0 && (
          <div className="conflict" role="status">
            正在模拟售罄，仅影响草稿预览。<button onClick={() => simulate([])}>结束模拟</button>
          </div>
        )}
        {error && data && (
          <div className="conflict" role="alert">
            {error}
          </div>
        )}
        {!data || !model || data.market !== market ? (
          <div className="waiting" role="status">
            {error ? (
              <>
                <p>{error}</p>
                <button className="light" onClick={() => bump((x) => x + 1)}>
                  重新读取
                </button>
              </>
            ) : (
              <>
                <span className="spin" />
                <p>正在读取 Shopify {markets[market]}市场商品…</p>
              </>
            )}
          </div>
        ) : view !== "manage" ? (
          <Front
            {...{
              view,
              arranged: review,
              sim: mode === "draft" ? sim : [],
              mode,
              setMode,
              device,
              setDevice,
              market,
              go,
            }}
          />
        ) : (
          <>
            <div className="prio-toolbar">
              <div>
                <div className="titleline">
                  <h1>商品排序</h1>
                  <span className={"chip " + (dirty ? "draft" : "")}>
                    {dirty ? "有未发布修改" : order.length ? "已发布" : "默认顺序"}
                  </span>
                </div>
                <p>首页圆图和全部商品页共用排序，切换市场仅用于预览和选品。</p>
              </div>
              <div className="prio-actions">
                <button
                  className="bare"
                  disabled={!undo.current.length}
                  aria-label="撤销上一步"
                  title="撤销上一步"
                  onClick={() => action("undo")}
                >
                  <Icon name="undo" size={19} />
                </button>
                <div ref={moreRef} className="more">
                  <button
                    className="light"
                    aria-expanded={open}
                    title="更多操作"
                    aria-label="更多操作"
                    onClick={() => showMore(!open)}
                  >
                    <Icon name="more" size={19} />
                  </button>
                  {open && (
                    <div className="menu">
                      <button disabled={data.previous === null} onClick={() => action("previous")}>
                        恢复上一版到草稿
                      </button>
                      <button disabled={!dirty} onClick={() => action("discard")}>
                        放弃未发布修改
                      </button>
                      <button disabled={!order.length} onClick={() => action("default")}>
                        恢复默认排序
                      </button>
                    </div>
                  )}
                </div>
                <button className="light" onClick={() => go("home")}>
                  <Icon name="view" />
                  前台预览
                </button>
                <button
                  className="prio-primary"
                  disabled={!dirty || stale || !!sim.length || saving}
                  onClick={() => action("publish")}
                >
                  <Icon name="publish" />
                  {saving ? "发布中…" : "发布排序"}
                </button>
              </div>
            </div>
            <div className="mobiletabs seg">
              <button aria-pressed={panel === "library"} onClick={() => setPanel("library")}>
                商品库 · {products.length}
              </button>
              <button aria-pressed={panel === "order"} onClick={() => setPanel("order")}>
                主推顺序 · {order.length}
              </button>
            </div>
            <div className={"workspace show-" + panel}>
              <Library key={market} {...{ products, order, sim, add }} />
              <div className="rightcol">
                <Priority
                  {...{
                    products,
                    order,
                    sim,
                    change,
                    remove,
                    toggle,
                    arranged: draft,
                    byId,
                    pick,
                  }}
                />
                <Peek arranged={draft} go={go} />
              </div>
            </div>
          </>
        )}
      </div>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {question && <Confirm question={question} onClose={decide} />}
    </div>
  );
}
