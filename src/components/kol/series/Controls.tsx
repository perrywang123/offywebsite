import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
  type PointerEvent,
} from "react";
import { Icon } from "../product-priority/Controls";
import type { SeriesEntry, SeriesRow } from "@/lib/catalog/series-navigation";
import { move, toggle } from "@/lib/catalog/series-navigation";

export const two = (n: number) => String(n).padStart(2, "0");
export function Photo({
  src,
  siteUrl,
  width = 240,
  alt = "",
  className = "",
}: {
  src?: string | null;
  siteUrl: string;
  width?: number;
  alt?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState("");
  if (!src || failed === src)
    return (
      <span className={className} role="img" aria-label="暂无图片">
        —
      </span>
    );
  const url = new URL(src, siteUrl);
  if (url.hostname === "cdn.shopify.com") url.searchParams.set("width", String(width));
  // The storefront and the admin can be hosted on separate origins.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      draggable={false}
      loading="lazy"
      className={className}
      src={url.href}
      alt={alt}
      onError={() => setFailed(src)}
    />
  );
}
export function Tool({
  icon,
  label,
  ...props
}: { icon: ComponentProps<typeof Icon>["name"]; label: string } & ComponentProps<"button">) {
  return (
    <button className="tool" aria-label={label} title={label} {...props}>
      <Icon name={icon} />
    </button>
  );
}
export function Actions({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!anchor.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [open]);
  return (
    <div
      className="anchor"
      ref={anchor}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          anchor.current?.querySelector("button")?.focus();
        }
      }}
    >
      <Tool icon="more" label={label} aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <div className="popup" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

export type Question = { title: string; detail: ReactNode; confirm?: string; accept: () => void };
export function Confirmation({ question, close }: { question: Question; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => {
      if (d.open) d.close();
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="series-question" onCancel={close}>
      <div className="modal">
        <h2 id="series-question">{question.title}</h2>
        {question.detail}
        <footer>
          <button className="bordered" onClick={close}>
            取消
          </button>
          <button
            className="primary"
            onClick={() => {
              close();
              question.accept();
            }}
          >
            {question.confirm ?? "确认"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
type ListProps = {
  pool: SeriesEntry[];
  rows: SeriesRow[];
  edit: (next: SeriesRow[]) => void;
  preview: (slug: string) => void;
  sortProducts: (collectionId: string) => void;
  siteUrl: string;
  live: SeriesRow[];
  notify: (message: string) => void;
};
export function OrderRows({
  pool,
  rows,
  edit,
  preview,
  sortProducts,
  siteUrl,
  live,
  notify,
}: ListProps) {
  const { list, placement, controls } = useOrdering(
    rows.length,
    (id, n) => edit(move(rows, id, n)),
    notify,
  );
  return (
    <ol className="rows" ref={list} aria-label="系列排序">
      {rows.map(({ id, visible }, i) => {
        const c = pool.find((c) => c.id === id)!;
        const rank = i + 1;
        const reorder = (n: number) => edit(move(rows, id, n));
        return (
          <li key={id} className={`entry ${visible ? "" : "off"} ${placement(id, i)}`}>
            {controls(id, c.name, i)}
            <Photo src={c.cover} className="cover" siteUrl={siteUrl} />
            <div className="who">
              <strong>{c.name}</strong>
              <span>
                {c.items.length} 款商品<span className="sep"> · </span>
                <button className="inline" onClick={() => preview(c.slug)}>
                  查看系列 <Icon name="view" size={13} />
                </button>
                {live.some((r) => r.id === id) && (
                  <button
                    className="sortProducts inline"
                    aria-label={c.name + " 商品排序"}
                    onClick={() => sortProducts(id)}
                  >
                    商品排序 <Icon name="arrow" size={13} />
                  </button>
                )}
                {!visible && <em>已隐藏</em>}
              </span>
            </div>
            <button
              className="switch"
              role="switch"
              aria-label={"展示 " + c.name}
              aria-checked={visible}
              onClick={() => edit(toggle(rows, id))}
            >
              <span />
            </button>
            <Actions label={c.name + " 的操作"}>
              <button disabled={!i} onClick={() => reorder(1)}>
                置顶
              </button>
              <button disabled={!i} onClick={() => reorder(rank - 1)}>
                上移
              </button>
              <button disabled={rank === rows.length} onClick={() => reorder(rank + 1)}>
                下移
              </button>
              {live.some((r) => r.id === id) && (
                <a
                  className="out"
                  href={new URL("/collections/" + encodeURIComponent(c.slug), siteUrl).href}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开原链接 ↗
                </a>
              )}
              {!c.core && (
                <button onClick={() => edit(rows.filter((r) => r.id !== id))}>移回待启用</button>
              )}
            </Actions>
          </li>
        );
      })}
    </ol>
  );
}

export function useOrdering(
  count: number,
  onMove: (id: string, rank: number) => void,
  notify: (text: string) => void,
) {
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<{ id: string; pointer: number; start: number; index: number } | null>(null);
  const [target, mark] = useState<number | null>(null);
  function start(e: PointerEvent<HTMLButtonElement>, id: string, index: number) {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, pointer: e.pointerId, start: e.clientY, index };
  }
  function track(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer || (Math.abs(e.clientY - d.start) < 4 && target === null))
      return;
    const nodes = Array.from(list.current!.children);
    const index = nodes.findIndex((node) => node.getBoundingClientRect().bottom > e.clientY);
    mark(index === -1 ? nodes.length - 1 : index);
    if (e.clientY < 80 || e.clientY > innerHeight - 60)
      window.scrollBy(0, e.clientY < 80 ? -12 : 12);
  }
  function cancel() {
    drag.current = null;
    mark(null);
  }
  function drop(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (d && d.pointer === e.pointerId && target !== null) onMove(d.id, target + 1);
    cancel();
  }

  function placement(id: string, i: number) {
    const dragging = target !== null && drag.current?.id === id;
    const insertion =
      target === i && !dragging ? (drag.current!.index < i ? "after" : "before") : "";

    return dragging ? "moving" : insertion;
  }
  function controls(id: string, name: string, i: number, product = false, filtered = false) {
    const rank = i + 1;
    const reorder = (n: number) => onMove(id, n);
    return (
      <>
        <button
          className="handle"
          disabled={filtered}
          aria-label={`拖动 ${name} 排序`}
          title="拖动排序，或使用上下方向键"
          onPointerDown={(e) => start(e, id, i)}
          onPointerMove={track}
          onPointerUp={drop}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              cancel();
              return;
            }
            const n = (
              { ArrowUp: rank - 1, ArrowDown: rank + 1, Home: 1, End: count } as Record<
                string,
                number
              >
            )[e.key];
            if (n !== undefined) {
              e.preventDefault();
              reorder(n);
            }
          }}
        >
          <Icon name="grip" size={18} />
        </button>
        <input
          className="rank"
          key={rank}
          inputMode="numeric"
          maxLength={3}
          aria-label={name + (product ? " 名次" : " 排名")}
          defaultValue={two(rank)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.value = two(rank);
            if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const n = Number(e.target.value);
            e.target.value = two(rank);
            if (!Number.isInteger(n) || n < 1 || n > count) {
              notify("请输入 1 到 " + count + " 之间的名次");
              return;
            }
            reorder(n);
          }}
        />
      </>
    );
  }
  return { list, placement, controls };
}
