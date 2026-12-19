import React, { useEffect, useRef, useState } from "react";
import {
  markets,
  reason,
  type PriorityItem,
  type Market,
  type arrange,
} from "@/lib/catalog/product-priority";
import logo from "../../../../public/assets/brand/is-offy-logo.png";
import Image from "next/image";
type Arrangement = ReturnType<typeof arrange<PriorityItem>>;
type ChangeRank = (id: string, rank: number) => void;
export type View = "manage" | "home" | "products";
export type Mode = "draft" | "live" | "base";
export type Device = "phone" | "desktop";
export type Question = { key: "publish" | "default"; title: string; body: string; confirm: string };
const icons = {
  expand: "M4 9V4h5M15 4h5v5M4 15v5h5M20 15v5h-5",
  menu: "M4 6h16M4 12h16M4 18h16",
  bars: "M4 5h16M4 12h16M4 19h16M8 3v4M16 10v4M10 17v4",
  circles:
    "M3 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M14 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M3 18a4 4 0 1 0 8 0 4 4 0 1 0-8 0M14 18a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  globe: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2C6 6 6 18 12 22 18 18 18 6 12 2Z",
  refresh: "M20 10a8.5 8.5 0 1 0-1 7m1-13v6h-6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  down: "m6 9 6 6 6-6",
  search: "M17 10.5a6.8 6.8 0 1 1-13.6 0 6.8 6.8 0 1 1 13.6 0M15.5 15.5l5 5",
  check: "m4 12 5 5L20 6",
  up: "M5 4h14M12 21V8m-6 6 6-6 6 6",
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  view: "M2 12c5-10 15-10 20 0-5 10-15 10-20 0M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  phone: "M7 2h10q1 0 1 2v16q0 2-1 2H7q-1 0-1-2V4q0-2 1-2ZM11 19h2",
  desktop: "M2 4h20v13H2zM8 21h8M12 17v4",
  stack: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  bag: "M4 7h16l-1 14H5zM9 9V6a3 3 0 1 1 6 0v3",
  undo: "M3 11h11a6 6 0 0 1 6 6v2M9 5l-6 6 6 6",
  left: "M20 12H4m7-7-7 7 7 7",
  publish: "M5 13v7h14v-7M12 3v12M7 8l5-5 5 5",
  info: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 11v5m0-9v.1",
};
export function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={["grip", "more"].includes(name) ? 3.4 : 1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
export const tabs = [
  ["manage", "排序管理", "bars"],
  ["home", "首页圆图", "circles"],
  ["products", "全部商品", "grid"],
] as const;
const statuses = {
  sale: "可售",
  pre: "预售",
  sold: "已售罄",
  hold: "已售罄",
  soon: "未开售",
};
function Photo({ p, size = 148, kind = "" }: { p?: PriorityItem; size?: number; kind?: string }) {
  const [failed, setFailed] = useState(false);
  if (!p?.photo || failed)
    return (
      <div className={"missing " + kind} role="img" aria-label="暂无商品图">
        —
      </div>
    );
  const url = new URL(p.photo);
  url.searchParams.set("width", String(size));
  return (
    // Shopify CDN serves the requested size directly on the separate admin origin.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={"product-img " + kind}
      src={url.href}
      alt=""
      onError={() => setFailed(true)}
      draggable="false"
    />
  );
}
export function Choice({
  label,
  value,
  change,
  choices,
  icon,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  choices: Record<string, string>;
  icon?: keyof typeof icons;
}) {
  return (
    <label className="choice">
      {icon && <Icon name={icon} />}
      <span>{choices[value]}</span>
      <Icon name="down" size={14} />
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {Object.entries(choices).map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
function RowStatus({ p, sim }: { p: PriorityItem; sim: string[] }) {
  const blocked = reason(p, sim);
  return (
    <span className={"status " + (blocked ? "inactive" : p.status)}>
      {blocked || statuses[p.status]}
    </span>
  );
}
export function Library({
  products,
  sim,
  order,
  add,
}: {
  products: PriorityItem[];
  sim: string[];
  order: string[];
  add: (item: PriorityItem) => void;
}) {
  const [query, setQuery] = useState(""),
    [series, setSeries] = useState("*"),
    [status, setStatus] = useState("*");
  const choices = Object.fromEntries([
    ["*", "全部系列"],
    ...products.map((p) => [p.series, p.series]),
  ]);
  const list = products.filter(
    (p) =>
      (series === "*" || p.series === series) &&
      (status === "*" ||
        (status === "eligible"
          ? !reason(p, sim) && !order.includes(p.id)
          : status === "other"
            ? p.merch || p.gift || p.display
            : status === "sold"
              ? ["已售罄", "模拟售罄"].includes(reason(p, sim))
              : !p.merch && !p.gift && !p.display && !sim.includes(p.id) && p.status === status)) &&
      [p.title, p.series, p.handle].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="panel library">
      <div className="panelhead">
        <h2>
          商品库 <small>{list.length}</small>
        </h2>
        <span className="caption">Shopify · {products[0]?.currency}</span>
      </div>
      <div className="prio-filters">
        <label className="prio-search">
          <Icon name="search" size={18} />
          <input
            placeholder="搜索商品名称或系列"
            aria-label="搜索商品名称或系列"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button aria-label="清空搜索" onClick={() => setQuery("")}>
              <Icon name="close" />
            </button>
          )}
        </label>
        <Choice label="系列" choices={choices} change={setSeries} value={series} />
        <Choice
          label="销售状态"
          choices={{
            "*": "全部状态",
            eligible: "可加入",
            sale: "可售",
            pre: "预售",
            sold: "已售罄",
            soon: "未开售",
            other: "赠品与周边",
          }}
          value={status}
          change={setStatus}
        />
      </div>
      <ul className="librarylist" aria-label="商品库">
        {list.map((p) => {
          const index = order.indexOf(p.id),
            block = reason(p, sim);
          return (
            <li key={p.id}>
              <Photo p={p} />
              <div className="producttext">
                <b title={p.title}>{p.title}</b>
                <span>
                  <RowStatus p={p} sim={sim} />
                  <span className="series" title={p.series}>
                    {p.series}
                  </span>
                </span>
              </div>
              {index >= 0 ? (
                <span className="added">
                  <Icon name="check" size={14} />
                  已加入
                </span>
              ) : block ? (
                <span className="notavail">不可加入</span>
              ) : (
                <button className="add" onClick={() => add(p)} aria-label={"加入主推 " + p.title}>
                  <Icon name="plus" size={15} />
                  加入主推
                </button>
              )}
            </li>
          );
        })}
        {!list.length && (
          <li className="none">
            <p>未找到匹配的商品</p>
            <button
              onClick={() => {
                setQuery("");
                setSeries("*");
                setStatus("*");
              }}
            >
              清空筛选
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
function Rank({
  id,
  title,
  n,
  max,
  change,
}: {
  id: string;
  title: string;
  n: number;
  max: number;
  change: ChangeRank;
}) {
  const [raw, setRaw] = useState(String(n));
  useEffect(() => setRaw(String(n)), [n]);
  return (
    <input
      className="rank"
      type="text"
      inputMode="numeric"
      maxLength={3}
      aria-label={title + " 主推名次"}
      title="输入名次后回车"
      value={raw}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        if (/^\d*$/.test(e.target.value)) setRaw(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setRaw(String(n));
          e.currentTarget.value = String(n);
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const next = Math.max(1, Math.min(max, Number(e.target.value) || n));
        setRaw(String(next));
        if (next !== n) change(id, next);
      }}
    />
  );
}
export function Priority({
  order,
  products,
  sim,
  byId,
  change,
  remove,
  toggle,
  arranged,
  pick,
}: {
  order: string[];
  products: PriorityItem[];
  sim: string[];
  byId: Map<string, string>;
  change: ChangeRank;
  remove: (id: string) => void;
  toggle: (id: string) => void;
  arranged: Arrangement;
  pick: () => void;
}) {
  type Hint = { id: string; n: number; slot: number };
  type Drag = Hint & { y: number; pointer: number; frame: number };
  const list = useRef<HTMLOListElement>(null),
    drag = useRef<Drag | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  function drop(e: React.PointerEvent, end: boolean) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    cancelAnimationFrame(d.frame);
    drag.current = null;
    setHint(null);
    if (end && list.current) {
      const rows = [...list.current.children];
      const idx = rows.findIndex((el) => e.clientY < el.getBoundingClientRect().bottom);
      const dest = idx < 0 ? rows.length : idx + 1;
      if (dest !== d.n) change(d.id, dest);
    }
  }
  function dragStart(e: React.PointerEvent<HTMLButtonElement>, id: string, n: number) {
    if (e.button !== 0 || drag.current) return;
    e.preventDefault();
    const grip = e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    const d: Drag = { frame: 0, id, n, slot: n, y: e.clientY, pointer: e.pointerId };
    drag.current = d;
    function frame() {
      if (drag.current !== d || !list.current) return;
      const r = list.current.getBoundingClientRect();
      const scroll = d.y < r.top + 24 ? -8 : d.y > r.bottom - 24 ? 8 : 0;
      if (scroll) list.current.scrollTop += scroll;
      const rows = [...list.current.children];
      const slot = rows.findIndex((el) => d.y < el.getBoundingClientRect().bottom);
      d.slot = slot < 0 ? rows.length : slot + 1;
      setHint((prev) => (prev?.id === id && prev.slot === d.slot ? prev : { id, n, slot: d.slot }));
      d.frame = requestAnimationFrame(frame);
    }
    frame();
  }
  useEffect(
    () => () => {
      if (drag.current) cancelAnimationFrame(drag.current.frame);
    },
    [],
  );
  return (
    <section className="panel order">
      <div className="panelhead">
        <h2>
          主推顺序 <small>{order.length}</small>
        </h2>
        <button className="pick" onClick={pick}>
          <Icon name="plus" size={15} />
          选商品
        </button>
        <span className="caption active-count">
          {arranged.active.length} 款生效
          {order.length > arranged.active.length
            ? " · " + (order.length - arranged.active.length) + " 款暂停"
            : ""}
        </span>
      </div>
      <p className="tip">拖动左侧手柄或输入名次，其他商品沿用原顺序。</p>
      {!order.length ? (
        <div className="prio-empty">
          <Icon name="stack" size={32} />
          <h3>当前沿用默认顺序</h3>
          <p>从商品库加入第一款主推商品。</p>
          <button className="light" onClick={pick}>
            去选商品
          </button>
        </div>
      ) : (
        <ol className="ordered" ref={list} aria-label="主推顺序">
          {order.map((id, i) => {
            const visible = products.find((p) => p.id === id);
            const title = visible?.title || byId.get(id) || "商品 #" + id,
              block = reason(visible, sim),
              paused = sim.includes(id),
              rank = arranged.items.findIndex((item) => item.id === id) + 1;
            return (
              <li
                key={id}
                data-rank={i + 1}
                className={[
                  hint?.id === id ? "dragging" : "",
                  hint?.slot === i + 1 && hint.n !== hint.slot
                    ? hint.slot > hint.n
                      ? "after"
                      : "before"
                    : "",
                  block ? "paused" : "",
                ].join(" ")}
              >
                <button
                  className="handle bare"
                  aria-label={"拖动排序 " + title}
                  title="拖动排序，或按键盘上下键移动"
                  onPointerDown={(e) => dragStart(e, id, i + 1)}
                  onPointerMove={(e) => {
                    if (drag.current?.pointer === e.pointerId) drag.current.y = e.clientY;
                  }}
                  onPointerUp={(e) => drop(e, true)}
                  onPointerCancel={(e) => drop(e, false)}
                  onLostPointerCapture={(e) => drop(e, false)}
                  onKeyDown={(e) => {
                    if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                      e.preventDefault();
                      change(id, i + 1 + (e.key === "ArrowDown" ? 1 : -1));
                    }
                  }}
                >
                  <Icon name="grip" size={19} />
                </button>
                <Rank id={id} title={title} n={i + 1} max={order.length} change={change} />
                <Photo p={visible} kind="rankphoto" />
                <div className="producttext">
                  <b title={title}>{title}</b>
                  <span>
                    {block || !visible ? (
                      <span className="warning">
                        {block} · 暂停{rank ? " · 第 " + rank + " 位" : ""}
                      </span>
                    ) : (
                      <>
                        <RowStatus p={visible} sim={sim} />
                        <span>前台第 {rank} 位</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="rowactions">
                  {(!block || paused) && (
                    <button
                      className={"simulate " + (paused ? "recover" : "")}
                      aria-label={(paused ? "恢复可售 " : "模拟售罄 ") + title}
                      onClick={() => toggle(id)}
                    >
                      {paused ? "恢复可售" : "模拟售罄"}
                    </button>
                  )}
                  <button
                    className="bare"
                    disabled={!i}
                    title="置顶"
                    aria-label={"置顶 " + title}
                    onClick={() => change(id, 1)}
                  >
                    <Icon name="up" />
                  </button>
                  <button
                    className="bare"
                    title="移除主推"
                    aria-label={"移除主推 " + title}
                    onClick={() => remove(id)}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="footnote">
        <Icon name="info" size={15} />
        售罄后暂停主推，恢复可售时自动回到原排名。
      </div>
    </section>
  );
}
export function Peek({ arranged, go }: { arranged: Arrangement; go: (view: View) => void }) {
  return (
    <section className="panel peek">
      <div className="panelhead">
        <h2>首页效果</h2>
        <button onClick={() => go("home")}>
          查看完整预览 <Icon name="arrow" size={16} />
        </button>
      </div>
      <div className="bubbles">
        {arranged.roster.slice(0, 12).map((p) => (
          <div key={p.id} title={p.title}>
            <Photo p={p} />
            <span>{p.title}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
export function Front({
  view,
  arranged,
  sim,
  mode,
  setMode,
  device,
  setDevice,
  market,
  go,
}: {
  view: View;
  arranged: Arrangement;
  sim: string[];
  mode: Mode;
  setMode: (m: Mode) => void;
  device: Device;
  setDevice: (d: Device) => void;
  market: Market;
  go: (view: View) => void;
}) {
  const circle = view === "home";
  const outer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  React.useLayoutEffect(() => {
    const measure = () => setWidth(outer.current?.clientWidth || 0);
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    measure();
    return () => observer.disconnect();
  }, []);
  const scale = device === "desktop" && width ? Math.min(1, (width - 0.5) / 1190) : 1;
  const shown = circle ? arranged.roster : arranged.items;
  return (
    <div className="preview">
      <div className="previewbar">
        <button className="return" onClick={() => go("manage")}>
          <Icon name="left" />
          返回排序
        </button>
        <div className="seg">
          {(
            [
              ["draft", "当前草稿"],
              ["live", "已发布"],
              ["base", "默认顺序"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} aria-pressed={key === mode} onClick={() => setMode(key)}>
              {label}
            </button>
          ))}
        </div>
        <div className="devices">
          {(
            [
              ["desktop", "电脑"],
              ["phone", "手机"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              aria-label={label + "预览"}
              aria-pressed={device === key}
              onClick={() => setDevice(key)}
            >
              <Icon name={key} size={18} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="viewinfo">
        <span>
          {markets[market]} · {shown.length} 件商品
        </span>
        <span>
          {mode === "base" ? "默认排序" : arranged.active.length + " 款主推生效"}
          {sim.length > 0 ? " · 模拟售罄中" : ""}
        </span>
      </div>
      <div ref={outer} className="preview-frame">
        <div
          style={scale < 1 ? { width: 1190, zoom: scale } : undefined}
          className={"device " + device}
        >
          <section className={"shop " + (circle ? "home" : "catalog")} lang="en">
            <div className="shopbar">
              <Image src={logo} alt="is.offy" width={76} height={30} unoptimized />
              <div className="navlabels" aria-hidden="true">
                NEW IN　　　 SHOP　　　 SERIES　　　 ABOUT US
              </div>
              <span>
                <Icon name="globe" size={16} />
                {market} <Icon name="bag" size={19} />
              </span>
            </div>
            <div className="shopbody">
              {circle ? (
                <h2>All Products</h2>
              ) : (
                <>
                  <p className="kicker">ALL PRODUCTS　/　{shown.length}</p>
                  <h2>PLUSH BAG CHARMS</h2>
                </>
              )}
              <div className={circle ? "bubbles roster" : "cards"}>
                {shown.map((p) => {
                  const sold = sim.includes(p.id) || p.status === "hold" || p.status === "sold";
                  const label = sold
                    ? "Sold out"
                    : p.status === "soon"
                      ? "Coming soon"
                      : p.status === "pre"
                        ? "Pre-order"
                        : "";
                  const ship =
                    label === "Pre-order" && p.date
                      ? new Date(p.date + "T12:00:00Z").toLocaleDateString("en-US", {
                          timeZone: "UTC",
                          month: "short",
                          day: "numeric",
                        })
                      : null;
                  return circle ? (
                    <div key={p.id} title={p.title}>
                      <Photo p={p} size={172} />
                      <span>{p.title}</span>
                    </div>
                  ) : (
                    <div key={p.id} className="shopcard">
                      <div className="imagebox">
                        <Photo p={p} size={590} />
                      </div>
                      <div className="details">
                        <b>{p.title}</b>
                        <span>{p.status === "soon" ? "Revealing soon" : p.price}</span>
                      </div>
                      {label && (
                        <p className="notice">
                          <span className={label === "Pre-order" ? "gold" : ""}>{label}</span>
                          {ship ? "Est. ship " + ship : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
export function Confirm({
  question,
  onClose,
}: {
  question: Question;
  onClose: (ok: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="question"
      onCancel={(e) => {
        e.preventDefault();
        onClose(false);
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(false);
      }}
    >
      <div className="dialogcontent">
        <h2 id="question">{question.title}</h2>
        <p>{question.body}</p>
        <div className="prio-actions">
          <button className="light" onClick={() => onClose(false)}>
            取消
          </button>
          <button className="prio-primary" onClick={() => onClose(true)}>
            {question.confirm}
          </button>
        </div>
      </div>
    </dialog>
  );
}
