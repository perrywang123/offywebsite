import { previewOrder } from "@/lib/catalog/series-product-order";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  visible,
  seriesMarkets,
  type SeriesEntry,
  type SeriesRow,
  type SeriesCatalog,
  type SeriesMarket,
  type PreviewProduct,
} from "@/lib/catalog/series-navigation";
import { Icon } from "../product-priority/Controls";
import { Photo, Tool, two } from "./Controls";
import logo from "../../../../public/assets/brand/is-offy-logo.png";

type Props = {
  data: SeriesCatalog;
  sorting?: { entry: SeriesEntry; ids: string[]; simulate?: string; focus?: string };
  rows: SeriesRow[];
  siteUrl: string;
  market: (cc: SeriesMarket) => void;
  mode: string;
  compare: (v: string) => void;
  path: string;
  go: (v: string) => void;
  wide: boolean;
  expand: (v: boolean) => void;
};
const url = (c: SeriesEntry) => "/collections/" + c.slug;
const panels = [
  ["/collections", "系列页"],
  ["/products", "商品分类"],
  ["/", "首页圆图"],
];
const statuses = {
  pre: "Pre-order",
  soon: "Coming soon",
  sold: "Sold out",
  hold: "Sold out",
  sale: "",
};
export function Preview({
  data,
  sorting,
  rows,
  siteUrl,
  market,
  mode,
  compare,
  path,
  go,
  wide,
  expand,
}: Props) {
  const focus = sorting?.focus;
  const options = sorting
    ? [
        [url(sorting.entry), "本系列"],
        ["/products", "All Products"],
        ["/", "首页圆图"],
      ]
    : panels;
  const [desktop, setDesktop] = useState(false);
  const [menu, setMenu] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, scale] = useState(1);
  useEffect(() => {
    const modal = dialog.current;
    if (!wide || !modal) return;
    modal.showModal();
    return () => {
      if (modal.open) modal.close();
    };
  }, [wide]);
  useEffect(() => {
    const viewport = frame.current!;
    const resize = () => scale(desktop ? Math.min(1, viewport.clientWidth / 1280) : 1);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [desktop, wide]);
  useEffect(() => {
    const viewport = frame.current!;
    viewport.scrollTop = 0;
    const active = viewport.querySelector<HTMLElement>(".tabs [aria-current]");
    if (active)
      active.parentElement!.scrollLeft =
        active.offsetLeft - (active.parentElement!.clientWidth - active.offsetWidth) / 2;
    if (focus) {
      const target = viewport.querySelector<HTMLElement>(".tracked, .pdp + h3");
      if (target)
        viewport.scrollTop +=
          target.getBoundingClientRect().top -
          viewport.getBoundingClientRect().top -
          (desktop ? 136 * zoom : 118);
    }
  }, [path, wide, mode, desktop, zoom, focus, sorting?.ids, sorting?.simulate, data.market]);
  function close() {
    setDesktop(false);
    expand(false);
    setMenu(false);
  }
  const list = visible(rows, data.pool);
  const selected = data.pool.find((c) => url(c) === path && rows.some((r) => r.id === c.id));
  const [pathname, query] = path.split("?");
  const sourceSlug = new URLSearchParams(query).get("series");
  const product = data.products.find((p) => "/products/" + p.handle === pathname);
  function navigate(to: string) {
    setMenu(false);
    go(to);
  }
  function link(to: string, label: ReactNode, cls = "") {
    return (
      <a
        key={to}
        href={new URL(to, siteUrl).href}
        className={cls}
        onClick={(e) => {
          e.preventDefault();
          navigate(to);
        }}
        aria-current={path === to ? "page" : undefined}
      >
        {label}
      </a>
    );
  }
  const links = list.map((c) => link(url(c), c.name));
  const all = link("/products", "All Products");
  const overview = list.length > 0 && link("/collections", "Series");
  const tabs = (
    <nav className="tabs" aria-label="Categories">
      {link("/products", "All")}
      {links}
    </nav>
  );
  const header = (
    <header className="sitehead">
      {link(
        "/",
        <Photo src={typeof logo === "string" ? logo : logo.src} alt="is.offy" siteUrl={siteUrl} />,
        "logo",
      )}
      <nav>
        <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
          Shop <Icon name="down" size={13} />
        </button>
        {overview}
      </nav>
      <span className="region">
        <Icon name="globe" />
        <span>
          Ship to {data.market} · {data.products[0]?.currency}
        </span>
        <b>{data.market}</b>
      </span>
      <button
        className="hamb"
        aria-label="菜单"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        <Icon name={menu ? "close" : "menu"} size={20} />
      </button>
      {menu && (
        <div className="shopmenu">
          {all}
          {links}
          {overview}
        </div>
      )}
    </header>
  );
  function hero(c: SeriesEntry, large = false) {
    const idx = list.indexOf(c);
    return (
      <div className={"sf-hero" + (large ? " large" : "")}>
        <Photo src={large ? c.heroImage : c.cover} width={1100} siteUrl={siteUrl} />
        <div>
          <small>
            {idx >= 0 && (large ? "OFFY · SERIES " : "") + two(idx + 1)}
            {large && (idx >= 0 ? " · " : "") + c.items.length + " LOOKS"}
          </small>
          <h2>{c.name}</h2>
          {large && c.tagline && <p>{c.tagline}</p>}
        </div>
        {!large && <strong>{c.items.length} LOOKS</strong>}
      </div>
    );
  }
  function grid(items: PreviewProduct[], source?: SeriesEntry) {
    return items.length ? (
      <div className="goods">
        {items.map((p) =>
          link(
            "/products/" + p.handle + (source ? "?series=" + encodeURIComponent(source.slug) : ""),
            <>
              <div className="media">
                <Photo src={p.photo} siteUrl={siteUrl} width={560} />
              </div>
              <h4>{p.title}</h4>
              <span>{p.price}</span>
              {statuses[p.status] && <small>{statuses[p.status]}</small>}
            </>,
            focus && p.id === focus ? "tracked" : "",
          ),
        )}
      </div>
    ) : (
      <div className="empty">No looks available in this market.</div>
    );
  }
  function members(c: SeriesEntry) {
    const current = sorting?.entry.id === c.id;
    const ids =
      current && mode === "draft" ? sorting.ids : current && mode === "base" ? [] : undefined;
    return previewOrder(data, c, ids, current && mode === "draft" ? sorting.simulate : undefined);
  }
  function content() {
    if (selected)
      return (
        <>
          {tabs}
          {hero(selected, true)}
          <div className="sf-wrap">
            <small>{selected.items.length} Looks</small>
            {grid(members(selected), selected)}
          </div>
        </>
      );
    if (product) {
      const source = data.pool.find(
        (c) =>
          c.slug === sourceSlug &&
          rows.some((r) => r.id === c.id) &&
          c.items.includes(product.handle),
      );
      const primary =
        source ??
        data.pool.find((c) => c.core && c.slug === product.series) ??
        list.find((c) => !c.core && c.items.includes(product.handle));
      const ordered =
        primary && (!product.merch || source || data.orders?.[primary.id]?.live.length);
      const group =
        product.merch && product.status === "soon"
          ? []
          : ordered
            ? members(primary)
            : product.merch
              ? data.products.filter((p) => p.merch)
              : [];
      const related = group.filter((p) => p.handle !== product.handle);
      const current = group.find((p) => p.handle === product.handle) ?? product;
      return (
        <div className="sf-wrap">
          <div className="crumbs">
            {all}
            {primary && list.includes(primary) && <> / {link(url(primary), primary.name)}</>}
          </div>
          <div className="pdp">
            <Photo src={product.photo} siteUrl={siteUrl} width={780} />
            <div>
              <h2>{product.title}</h2>
              <p>
                {product.price} · {product.currency}
              </p>
              <b>{statuses[current.status]}</b>
            </div>
          </div>
          {related.length > 0 && (
            <>
              <h3>More from this series</h3>
              {grid(related, source)}
            </>
          )}
        </div>
      );
    }
    if (path === "/products")
      return (
        <>
          {tabs}
          <div className="sf-wrap">
            <small>Catalog · {data.products.length} looks</small>
            <h1>Plush Bag Charms</h1>
            <p>
              Explore OFFY plush bag charms. Find the curly-haired companion that feels like you.
            </p>
            {grid(data.products)}
          </div>
        </>
      );
    if (path === "/")
      return (
        <div className="sf-wrap">
          <h2>All Products</h2>
          <div className="roster">
            {data.products
              .filter((p) => !p.merch)
              .map((p) =>
                link(
                  "/products/" + p.handle,
                  <>
                    <Photo src={p.photo} siteUrl={siteUrl} width={156} />
                    <span>{p.title}</span>
                  </>,
                  focus && p.id === focus ? "tracked" : "",
                ),
              )}
          </div>
        </div>
      );
    return (
      <div className="sf-wrap">
        <small>Series</small>
        <h1>All looks</h1>
        <div className="sf-list">
          {list.length
            ? list.map((c) => link(url(c), hero(c)))
            : link("/products", "Browse All Products →")}
        </div>
      </div>
    );
  }
  const pane = (
    <>
      <div className="cardhead">
        <h2>前台预览</h2>
        <label className="country">
          <Icon name="globe" size={16} />
          <select
            aria-label="预览市场"
            value={data.market}
            onChange={(e) => market(e.target.value as SeriesMarket)}
          >
            {Object.entries(seriesMarkets).map(([k, n]) => (
              <option key={k} value={k}>
                {n} · {k}
              </option>
            ))}
          </select>
          <Icon name="down" size={13} />
        </label>
        <div className="device">
          <Tool
            label="手机预览"
            icon="phone"
            aria-pressed={!desktop}
            onClick={() => setDesktop(false)}
          />
          <Tool
            label="电脑预览"
            icon="desktop"
            aria-pressed={desktop}
            onClick={() => {
              setDesktop(true);
              expand(true);
            }}
          />
        </div>
        {wide ? (
          <Tool label="退出预览" icon="close" onClick={close} />
        ) : (
          <Tool label="放大预览" icon="expand" onClick={() => expand(true)} />
        )}
      </div>
      <div className="previewbar">
        <nav>
          {options.map(([v, n]) => (
            <button
              key={v}
              aria-pressed={path === v || (v === "/collections" && !!selected)}
              onClick={() => navigate(v)}
            >
              {n}
            </button>
          ))}
        </nav>
        <select
          aria-label="比较版本"
          value={mode}
          onChange={(e) => {
            setMenu(false);
            compare(e.target.value);
          }}
        >
          <option value="draft">当前草稿</option>
          <option value="live">已发布版本</option>
          {sorting && <option value="base">默认顺序</option>}
        </select>
      </div>
      <div className="canvas">
        <div ref={frame} className={"viewport " + (desktop ? "desk" : "mobile")}>
          <div className="store" style={{ width: "100%", zoom }}>
            <div className="site" lang="en">
              {header}
              {content()}
              <footer className="sf-foot">
                <strong>is.offy</strong>
                <div>
                  {all}
                  {overview}
                </div>
                {!!list.length && (
                  <div>
                    <b>Series</b>
                    {links}
                  </div>
                )}
              </footer>
            </div>
          </div>
        </div>
      </div>
    </>
  );
  return wide ? (
    <dialog aria-label="前台预览" onCancel={close} ref={dialog} className="card pane expanded">
      {pane}
    </dialog>
  ) : (
    <section aria-label="前台预览" className="card pane">
      {pane}
    </section>
  );
}
