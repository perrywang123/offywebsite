"use client";
import React, { useEffect, useState, useRef, useLayoutEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { AboutLanding, OffyStory } from "@/components/about/AboutStory";
import storyStyles from "@/components/about/AboutStory.module.css";
import {
  aboutImageLimit,
  aboutMediaPrefix,
  aboutStateSchema,
  aboutSchema,
  defaultAbout,
  type AboutState,
  type AboutContent,
  type AboutImage,
  type ArtName,
} from "@/lib/content/about-config";
import ui from "./AboutEditor.module.css";
type Props = {
  siteUrl: string;
  request: (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>;
  onSessionExpired: () => void;
  onLogout?: () => void;
};
type Visibility = keyof AboutContent["show"];
type Section = Exclude<Visibility, "quote" | "sketches" | "full"> | "intro";
type Group = [Section, string, string];
const groups: Group[][] = [
  [
    ["intro", "品牌宣言", ""],
    ["pair", "双图", "pair"],
    ["cta", "按钮与链接", ".storyCta"],
  ],
  [
    ["banner", "首图", ""],
    ["creator", "创作者", "the-creator"],
    ["world", "故事与手稿", "offys-world"],
    ["reflection", "作者自述", "gias-own-words"],
    ["collection", "角色图集", "offy-collection"],
  ],
];
const chapters = groups[1].slice(1);
const names = {
  "offy-illustration-pair": "OFFY 插画",
  "gia-about": "Gia 肖像",
  "story-banner": "黑白横幅",
  "gia-story": "创作者照片",
  "offy-expressions": "表情草图",
  "offy-prototype": "角色原型",
  "collection-mark": "图集标志",
  "collection-artwork": "高清原图",
};
function Thumbnail({ image, src }: { image: AboutImage; src: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- Unpublished media requires an authenticated request.
  return <img src={src} alt={image.alt} />;
}
function imageUrl(site: string, src: string) {
  return src.startsWith(aboutMediaPrefix)
    ? "/api/admin/kol/about/media/" + src.slice(aboutMediaPrefix.length)
    : site + src;
}
function failure(e: unknown, expire: () => void) {
  if ((e as { status?: number })?.status === 401) expire();
  return e instanceof Error ? e.message : "操作失败，请重试";
}
export function AboutEditor(props: Props) {
  const { request, onSessionExpired } = props;
  const [initial, loaded] = useState<AboutState | null>(null);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request("about", undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) loaded(aboutStateSchema.parse(result));
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(failure(e, onSessionExpired));
      });
    return () => controller.abort();
  }, [attempt, request, onSessionExpired]);
  if (!initial)
    return error ? (
      <div role="alert">
        {error}{" "}
        <button
          onClick={() => {
            fail("");
            retry(attempt + 1);
          }}
        >
          重试
        </button>
      </div>
    ) : (
      <p>正在读取品牌内容…</p>
    );
  return <Editor {...props} initial={initial} />;
}
const Icon = ({
  name,
}: {
  name: "pc" | "phone" | "open" | "reset" | "photo" | "up" | "down" | "remove" | "plus";
}) => (
  <svg
    aria-hidden="true"
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.65"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path
      d={
        {
          pc: "M3 4h18v13H3z M12 17v4 M8 21h8",
          phone: "M6 2h12v20H6z M11 19h2",
          open: "M6 18 18 6 M7 6h11v11",
          reset: "M3 12a9 9 0 1 1 3 6 M3 5v7h7",
          photo: "M3 4h18v16H3z M3 16l5-5 5 5 4-4 4 4 M16 8h.2",
          up: "M5 12l7-7 7 7 M12 5v15",
          down: "M5 12l7 7 7-7 M12 19V4",
          remove: "M5 7h14 M10 4h4 M7 7l1 13h8l1-13 M11 10v7 M14 10v7",
          plus: "M4 12h16 M12 4v16",
        }[name]
      }
    />
  </svg>
);
const json = JSON.stringify;
// A separate viewport uses the storefront module's own mobile breakpoints.
function prepareFrame(doc: Document) {
  for (const node of document.querySelectorAll("link[rel=stylesheet],style")) {
    doc.head.append(node.cloneNode(true));
  }
  const base = doc.createElement("style");
  base.textContent = `body{margin:0;background:white;color:#1d1915;font:16px/1.5 -apple-system,"SF Pro Text","Segoe UI","Helvetica Neue","PingFang SC",sans-serif;-webkit-font-smoothing:antialiased}
 :where(p,h1,h2,h3,blockquote,ul,figure){margin:0;padding:0}img{display:block;max-width:100%;height:auto}
 .sr-only{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.container-site{margin-inline:auto}
 a{color:inherit}html{scroll-behavior:auto}`;
  doc.head.append(base);
  return doc;
}
function Preview({
  content,
  story,
  focus,
  go,
  phone,
  src,
}: {
  content: AboutContent;
  story: boolean;
  focus: { target: string };
  go: (href: string) => void;
  phone: boolean;
  src: (url: string) => string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, resize] = useState(0);
  const [frame, ready] = useState<Document | null>(null);
  useLayoutEffect(() => {
    if (!stage.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => resize(e.contentRect.width));
    ro.observe(stage.current);
    return () => ro.disconnect();
  }, []);
  const w = phone ? 375 : 1200;
  const scale = Math.min(1, size / w) || 0.5;
  useEffect(() => {
    if (!frame?.defaultView) return;
    const el = focus.target
      ? focus.target === ".storyCta"
        ? frame.getElementsByClassName(storyStyles.storyCta)[0]
        : frame.getElementById(focus.target)
      : null;
    frame.documentElement.scrollTop = el
      ? el.getBoundingClientRect().top + frame.documentElement.scrollTop - 25
      : 0;
  }, [frame, focus, phone, story, scale]);
  return (
    <div className={ui.stage} ref={stage}>
      <div className={ui.canvas + " " + (phone ? ui.narrow : "")} style={{ width: w * scale }}>
        <iframe
          title="品牌页实时预览"
          style={{ width: w, height: 100 / scale + "%", transform: "scale(" + scale + ")" }}
          srcDoc="<!doctype html><html lang='en'><head><title>OFFY</title></head><body></body></html>"
          onLoad={(e) => {
            const doc = e.currentTarget.contentDocument;
            if (doc) ready(prepareFrame(doc));
          }}
        />
        {frame &&
          createPortal(
            story ? (
              <OffyStory content={content} preview={{ src, go }} />
            ) : (
              <AboutLanding content={content} preview={{ src, go }} />
            ),
            frame.body,
          )}
      </div>
    </div>
  );
}
type Options = { multi?: boolean; rows?: number; help?: string; focus?: () => void };
function Field({
  label,
  value,
  change,
  multi = false,
  rows,
  help,
  focus,
}: Options & { label: string; value: string | string[]; change: (v: string | string[]) => void }) {
  const a = Array.isArray(value);
  const props = {
    value: a ? value.join("\n") : value,
    onFocus: focus,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      change(a ? e.target.value.split("\n") : e.target.value),
  };
  return (
    <label className={ui.field}>
      <span>
        {label}
        {a && <small>每行一段</small>}
      </span>
      {multi || a ? (
        <textarea
          rows={rows || Math.min(12, Math.max(3, Math.ceil(props.value.length / 48) + 1))}
          {...props}
        />
      ) : (
        <input {...props} />
      )}
      {help && <small>{help}</small>}
    </label>
  );
}
function Upload({ text = "替换图片", onSelect }: { text?: string; onSelect: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        type="file"
        hidden
        ref={ref}
        aria-label={text}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onSelect(file);
        }}
      />
      <button type="button" onClick={() => ref.current?.click()}>
        <Icon name="photo" />
        {text}
      </button>
    </>
  );
}
function Editor({
  initial,
  siteUrl,
  request,
  onSessionExpired,
  onLogout,
}: Props & { initial: AboutState }) {
  const defaults = useMemo(defaultAbout, []);
  const site = siteUrl.replace(/\/$/, "");
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(site);
  const srcFor = (src: string) => imageUrl(site, src);

  const [decision, ask] = useState<{ text: string; ok: string; action: () => void } | null>(null);
  const confirmChange = (text: string, ok: string, action: () => void) => ask({ text, ok, action });
  const [snap, setSnap] = useState(initial),
    [c, set] = useState(() => structuredClone(initial.draft));
  const [story, page] = useState(false),
    [section, tab] = useState<Section>("intro"),
    [focus, setFocus] = useState({ target: "" });
  const [phone, device] = useState(false),
    [live, compare] = useState(false),
    [view, mobile] = useState(false);
  const [busy, wait] = useState(false),
    [flash, msg] = useState(""),
    [error, err] = useState("");
  const [selected, pick] = useState({ sketches: 0, looks: 0, reflections: 0 });
  const left = useRef<HTMLDivElement>(null);
  const dirty = json(c) !== json(snap.draft),
    pending = json(snap.live) !== json(c);
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => msg(""), 3500);
    return () => clearTimeout(id);
  }, [flash]);
  const jump = (target: string) => {
    setFocus({ target });
  };
  function switchSection(isStory: boolean, id?: Section) {
    const all = groups[+isStory],
      choice = all.find(([key]) => id === key) || all[0];
    page(isStory);
    tab(choice[0]);
    jump(choice[2]);
    left.current?.scrollTo?.(0, 0);
  }
  function go(href: string) {
    if (href === "/about") switchSection(false);
    else if (href === "/our-story" || chapters.some(([, , id]) => href === "/our-story#" + id))
      switchSection(true, chapters.find(([, , id]) => href === "/our-story#" + id)?.[0]);
    else if (/^https:\/\//.test(href)) msg("自定义链接请在发布后的主站页面中打开");
    else err("请先选择有效的跳转目标");
  }
  // structuredClone preserves shared references. Editing the cloned target also
  // updates the corresponding nested entry without mutating the current draft.
  function edit(obj: object, k: string, v: unknown) {
    const { next, target } = structuredClone({ next: c, target: obj });
    Object.assign(target, k === "picture" ? v : { [k]: v });
    set(next);
    compare(false);
    err("");
    msg("");
  }
  const { about: a, story: s, show, links } = c;
  const field = <K extends string>(
    label: string,
    obj: Record<K, string | string[]>,
    k: K,
    options: Options = {},
  ) => <Field label={label} value={obj[k]} change={(v) => edit(obj, k, v)} {...options} />;
  const toggle = (k: Visibility, label: string, anchor = "") => (
    <label className={ui.toggle}>
      <span>{label}</span>
      <input
        type="checkbox"
        checked={show[k]}
        onChange={(e) => {
          edit(show, k, e.target.checked);
          jump(anchor);
        }}
      />
    </label>
  );
  async function upload(file: File, done: (value: Omit<AboutImage, "alt">) => void) {
    if (file.size > aboutImageLimit) return err("请选择 10 MB 以内的图片");
    wait(true);
    err("");
    try {
      const out = await request("about/media", file);
      done(out as Omit<AboutImage, "alt">);
      msg("图片已载入，请核对说明后保存");
    } catch (e) {
      err(failure(e, onSessionExpired));
    } finally {
      wait(false);
    }
  }
  function picture(key: ArtName | "looks" | "sketches", chosen?: AboutImage, caption?: string) {
    const entry = key as ArtName;
    const pic = chosen ?? c.art[entry],
      title = caption ?? names[entry],
      base = defaults.art[entry];
    const isFull = key === "collection-artwork";
    return (
      <section className={ui.pic} key={key}>
        <div className={ui.thumb}>
          <Thumbnail image={pic} src={srcFor(pic.src)} />
        </div>
        <div className={ui.picInfo}>
          <b>{title}</b>
          <div className={ui.actions}>
            <Upload onSelect={(f) => upload(f, (asset) => edit(pic, "picture", asset))} />
            {base && pic.src !== base.src && (
              <button
                onClick={() => {
                  edit(pic, "picture", base);
                }}
              >
                还原
              </button>
            )}
          </div>
        </div>
        {field(
          isFull
            ? "原图链接文字"
            : ["story-banner", "collection-mark"].includes(key)
              ? "图片说明（装饰图可留空）"
              : "图片说明",
          pic,
          "alt",
          { multi: true, rows: 2 },
        )}
      </section>
    );
  }
  const limits = { looks: 60, sketches: 20, reflections: 20 };
  function list(key: keyof typeof limits, label: string, anchor: string) {
    const text = key === "reflections",
      parent = text ? s : c,
      arr = text ? s.reflections : c[key],
      idx = Math.min(selected[key], arr.length - 1),
      active = arr[idx];
    const select = (i: number) => {
      pick({ ...selected, [key]: i });
      jump(text ? "thought-" + i : anchor);
    };
    function move(i: number) {
      const copy = [...arr];
      copy.splice(i, 0, ...copy.splice(idx, 1));
      edit(parent, key, copy);
      select(i);
    }
    function append(val: (typeof arr)[number]) {
      edit(parent, key, [...arr, val]);
      select(arr.length);
    }
    return (
      <section className={ui.sequence}>
        <div className={ui.rail}>
          <b>
            {label} · {arr.length}
          </b>
          {arr.length < limits[key] &&
            (text ? (
              <button onClick={() => append({ title: "", paragraphs: [""] })}>
                <Icon name="plus" />
                新增小节
              </button>
            ) : (
              <Upload
                text={"添加" + label}
                onSelect={(file) => upload(file, (asset) => append({ ...asset, alt: "" }))}
              />
            ))}
        </div>
        <div className={text ? ui.pillrow : ui.strip}>
          {arr.map((item, i) => (
            <button
              key={i}
              className={i === idx ? ui.on : ""}
              aria-pressed={i === idx}
              aria-label={label + (i + 1)}
              onClick={() => select(i)}
            >
              {"title" in item ? (
                "第 " + (i + 1) + " 节"
              ) : (
                <Thumbnail image={item} src={srcFor(item.src)} />
              )}
            </button>
          ))}
        </div>
        <div className={ui.rail}>
          <small>
            已选择 {idx + 1} / {arr.length}
          </small>
          <div className={ui.actions}>
            <button disabled={!idx} onClick={() => move(idx - 1)} title="前移" aria-label="前移">
              <Icon name="up" />
            </button>
            <button
              disabled={idx === arr.length - 1}
              onClick={() => move(idx + 1)}
              title="后移"
              aria-label="后移"
            >
              <Icon name="down" />
            </button>
            <button
              disabled={arr.length <= 1}
              aria-label="移除选中项"
              title="移除选中项"
              onClick={() => {
                confirmChange("移除选中的" + label + "？发布后才会影响前台。", "移除", () => {
                  edit(
                    parent,
                    key,
                    arr.filter((_, i) => i !== idx),
                  );
                  select(Math.max(0, idx - 1));
                });
              }}
            >
              <Icon name="remove" />
            </button>
          </div>
        </div>
        {"title" in active ? (
          <>
            {field("小节标题", active, "title", { multi: true, rows: 2 })}
            {field("小节正文", active, "paragraphs", { rows: 15 })}
          </>
        ) : (
          picture(key === "looks" ? "looks" : "sketches", active, label + " " + (idx + 1))
        )}
      </section>
    );
  }
  const block = {
    intro: () => (
      <>
        {field("主标题", a, "title")}
        {field("品牌宣言", a, "paragraphs", {
          rows: 12,
          help: "手机上最后一段使用较小灰字，其余段落保持主字号。",
        })}
      </>
    ),
    pair: () => (
      <>
        {toggle("pair", "显示 OFFY 与 Gia 双图", "pair")}
        {picture("offy-illustration-pair")}
        {picture("gia-about")}
      </>
    ),
    cta: () => (
      <>
        {toggle("cta", "显示故事按钮", ".storyCta")}
        {field("按钮文字", a, "cta")}
        <label className={ui.field}>
          <span>跳转目标</span>
          <select
            value={links.target.startsWith("/our-story") ? links.target : "custom"}
            onChange={(e) =>
              edit(links, "target", e.target.value === "custom" ? "" : e.target.value)
            }
          >
            <option value="/our-story">Our Story · 故事页顶部</option>
            {chapters.map(([key, name, id]) => (
              <option key={key} disabled={!show[key as Visibility]} value={"/our-story#" + id}>
                {name}
                {!show[key as Visibility] ? "（已隐藏）" : ""}
              </option>
            ))}
            <option value="custom">自定义 HTTPS 链接</option>
          </select>
        </label>
        {!links.target.startsWith("/our-story") &&
          field("完整网址", links, "target", { help: "仅支持 https:// 开头的完整地址。" })}
      </>
    ),
    banner: () => (
      <>
        {toggle("banner", "显示故事页横幅")}
        {picture("story-banner")}
        {field("页面标题（供读屏使用）", s, "title")}
        {field("顶部和底部返回文字", links, "back", {
          help: "两处返回均指向 About Us，避免迷失阅读位置。",
        })}
      </>
    ),
    creator: () => (
      <>
        {field("章节标题", s, "creatorTitle")}
        {field("作者小标题", s, "creatorLabel")}
        {field("导语", s, "creatorIntro", { multi: true })}
        {picture("gia-story")}
        {field("创作者介绍", s, "creatorParagraphs")}
        {toggle("quote", "显示作者引语", "quote")}
        {field("引语标题", s, "quoteLabel", { focus: () => jump("quote") })}
        {field("作者引语", s, "quoteParagraphs", { focus: () => jump("quote") })}
      </>
    ),
    world: () => (
      <>
        {field("章节标题", s, "worldTitle")}
        {field("副标题", s, "worldSubtitle", { multi: true, rows: 2 })}
        {picture("offy-expressions")}
        {field("角色起源", s, "originParagraphs", { focus: () => jump("origin") })}
        {field("收尾句", s, "originClosing", {
          multi: true,
          rows: 2,
          focus: () => jump("closing"),
        })}
        {field("岛屿小标题", s, "islandTitle", { focus: () => jump("island") })}
        {field("岛屿故事", s, "islandParagraphs", { focus: () => jump("island") })}
        {toggle("sketches", "显示手稿", "sketches")}
        {list("sketches", "手稿", "sketches")}
      </>
    ),
    reflection: () => (
      <>
        {field("章节标题", s, "reflectionTitle")}
        {field("作者署名", s, "reflectionLabel")}
        {list("reflections", "自述", "")}
      </>
    ),
    collection: () => (
      <>
        {field("图集标题", s, "collectionTitle")}
        {field("版权行", s, "copyright")}
        {field("版权说明", s, "rights", { multi: true })}
        {picture("collection-mark")}
        {picture("offy-prototype")}
        {list("looks", "角色", "roster")}
        {toggle("full", "显示查看原图链接", "roster")}
        {picture("collection-artwork")}
      </>
    ),
  };
  const chapter = chapters.find((x) => x[0] === section);
  function replace(content: AboutContent) {
    set(structuredClone(content));
    pick({ looks: 0, sketches: 0, reflections: 0 });
    compare(false);
    err("");
    jump("");
  }
  async function save(apply: boolean) {
    const next = structuredClone(c);

    for (const obj of [next.about, next.story, ...next.story.reflections])
      for (const [k, v] of Object.entries(obj)) {
        if (Array.isArray(v) && k !== "reflections")
          Object.assign(obj, { [k]: v.filter((item) => typeof item === "string" && item.trim()) });
      }

    wait(true);
    err("");
    try {
      const checked = aboutSchema.safeParse(next);
      if (!checked.success) {
        const issue = checked.error.issues[0];
        return err(issue.path.join(" / ") + " " + issue.message);
      }
      const data = aboutStateSchema.parse(
        await request(apply ? "about/publish" : "about/draft", {
          content: checked.data,
          version: snap.version,
        }),
      );
      setSnap(data);
      set(structuredClone(data.draft));
      compare(false);
      msg(apply ? "主站已更新 · v" + data.revision : "草稿已保存，前台保持不变");
    } catch (e) {
      err(failure(e, onSessionExpired));
    } finally {
      wait(false);
    }
  }
  return (
    <div className={ui.editor}>
      {decision && (
        <dialog
          className={ui.confirm}
          aria-labelledby="confirm-title"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => ask(null)}
        >
          <h2 id="confirm-title">{decision.ok}</h2>
          <p>{decision.text}</p>
          <div className={ui.actions}>
            <button onClick={() => ask(null)}>取消</button>
            <button
              className={ui.primary}
              onClick={() => {
                ask(null);
                decision.action();
              }}
            >
              {decision.ok}
            </button>
          </div>
        </dialog>
      )}
      <header className={ui.top}>
        <div className={ui.brand}>
          <h1>About Us 配置</h1>
          {local && <span className={ui.local}>本地环境</span>}
          {onLogout && (
            <button className={ui.logout} onClick={onLogout}>
              退出登录
            </button>
          )}
        </div>
        <div className={ui.actions}>
          <span className={ui.saveState}>
            {busy
              ? "处理中…"
              : dirty
                ? "有未保存的修改"
                : pending
                  ? "草稿已保存"
                  : "已发布 · v" + snap.revision}
          </span>
          <button disabled={busy || !dirty} onClick={() => save(false)}>
            保存草稿
          </button>
          <button
            className={ui.primary}
            disabled={busy || (!pending && !dirty)}
            onClick={() =>
              confirmChange(
                "将 About Us 和 Our Story 一起保存并发布至 " + site + " ？",
                "确认发布",
                () => save(true),
              )
            }
          >
            保存并发布
            <Icon name="open" />
          </button>
        </div>
      </header>
      {(error || flash) && (
        <div
          role="status"
          className={ui.flash + " " + (error ? ui.err : "")}
          onClick={() => {
            err("");
            msg("");
          }}
        >
          {error || flash}　×
        </div>
      )}
      <div className={ui.workspace}>
        <aside className={view ? ui.hiddenMobile : ""}>
          <div className={ui.tabs}>
            {["About Us", "Our Story"].map((name, i) => (
              <button key={name} aria-pressed={story === !!i} onClick={() => switchSection(!!i)}>
                {name}
              </button>
            ))}
          </div>
          <div className={ui.subnav}>
            {groups[+story].map(([key, name]) => (
              <button
                key={key}
                aria-pressed={section === key}
                onClick={() => switchSection(story, key)}
              >
                {name}
                {key !== "intro" && show[key] === false && <span title="已隐藏"> ·</span>}
              </button>
            ))}
          </div>
          <div className={ui.fields} ref={left}>
            <fieldset disabled={busy}>
              {chapter && section !== "intro" && toggle(section, "显示" + chapter[1], chapter[2])}
              {section !== "intro" && show[section] === false && (
                <p className={ui.muted}>当前已隐藏，内容会保留。重新开启即可预览。</p>
              )}
              {block[section]()}
              {!["intro", "cta", "reflection"].includes(section) && (
                <small>支持 JPG、PNG、WebP 静态图片，单张不超过 10 MB。发布前仅后台可见。</small>
              )}
            </fieldset>
          </div>
          <div className={ui.tools}>
            <button
              disabled={busy}
              onClick={() => {
                confirmChange("将两页的原始图文放回编辑区？发布后才会生效。", "恢复默认", () =>
                  replace(defaults),
                );
              }}
            >
              <Icon name="reset" />
              恢复默认
            </button>
            <button
              disabled={busy || (!dirty && !pending)}
              onClick={() => {
                confirmChange(
                  "放弃当前编辑，重新载入主站版本？已保存的草稿会保留，直到你再次保存。",
                  "重新载入",
                  () => replace(snap.live),
                );
              }}
            >
              载入已发布版
            </button>
          </div>
        </aside>
        <section className={ui.display + " " + (view ? "" : ui.hiddenMobile)}>
          <div className={ui.toolbar}>
            <div className={ui.mode}>
              <button aria-pressed={!live} onClick={() => compare(false)}>
                实时预览
              </button>
              <button aria-pressed={live} onClick={() => compare(true)}>
                已发布
              </button>
            </div>
            <div className={ui.devices}>
              {["电脑", "手机"].map((n, i) => (
                <button
                  key={n}
                  aria-label={n}
                  aria-pressed={phone === !!i}
                  onClick={() => device(!!i)}
                >
                  <Icon name={i ? "phone" : "pc"} />
                  <span>{n}</span>
                </button>
              ))}
            </div>
            <a
              className={ui.visit}
              target="_blank"
              rel="noopener"
              href={site + (story ? "/our-story" : "/about")}
            >
              主站
              <Icon name="open" />
            </a>
          </div>
          <Preview src={srcFor} {...{ content: live ? snap.live : c, story, focus, go, phone }} />
          <div className={ui.caption}>
            <span>{live ? "已发布版本 v" + snap.revision : "实时预览 · 编辑内容仅在此处可见"}</span>
            <span>
              {story ? "/our-story" : "/about"}　{phone ? "375" : "1200"} px
            </span>
          </div>
        </section>
      </div>
      <button
        className={ui.mobileSwitch}
        onClick={() => {
          mobile(!view);
          device(true);
        }}
      >
        {view ? "返回编辑" : "查看预览"}　{story ? "Our Story" : "About Us"}
      </button>
    </div>
  );
}
