"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  defaultProductDetailContent,
  isProductDetailImageSource,
  maxGuideItems,
  maxSpecItems,
  productDetailContentVersionSchema,
  productDetailImageByteLimit,
  productDetailImageMaxEdge,
  productDetailMediaPrefix,
  type ProductDetailContent,
  type ProductDetailContentVersion,
  type ProductDetailGuideItem,
  type ProductDetailSpecItem,
} from "@/lib/product-detail-content";

const path = "product-detail";
const sections = [
  ["guides", "规格图模块"],
  ["specs", "规格与运费段落"],
] as const;
type Section = (typeof sections)[number][0];

async function prepareImage(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error("请选择 20 MB 以内的图片。");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("无法打开图片，请选择 JPG、PNG、WebP 或 AVIF。");
  }
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器暂时无法处理图片，请重试。");
    for (const edge of [productDetailImageMaxEdge, 1920]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.76, 0.64]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/webp", quality),
        );
        if (blob && blob.size <= productDetailImageByteLimit) return blob;
      }
    }
    throw new Error("图片仍然过大，请缩小后重试。");
  } finally {
    bitmap.close();
  }
}

function nextId(prefix: string, existing: { id: string }[]) {
  const taken = new Set(existing.map((item) => item.id));
  for (let n = 1; n < 1000; n++) {
    const candidate = `${prefix}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix}-${Date.now()}`;
}

function GuideImageCard({
  item,
  index,
  total,
  siteUrl,
  onChange,
  onUpload,
  onMove,
  onRemove,
}: {
  item: ProductDetailGuideItem;
  index: number;
  total: number;
  siteUrl: string;
  onChange: (patch: Partial<ProductDetailGuideItem>) => void;
  onUpload: (file: File) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const title = `规格图 ${index + 1}`;
  const source = item.image.trim();
  const preview =
    !source || !isProductDetailImageSource(source)
      ? null
      : source.startsWith(productDetailMediaPrefix)
        ? `/api/admin/kol/${path}/media/${source.slice(productDetailMediaPrefix.length)}`
        : new URL(source, siteUrl).href;
  const [broken, setBroken] = useState<string | null>(null);

  return (
    <section className="home-editor-row" aria-label={title}>
      <div className="home-editor-row-heading">
        <h3>
          {title}
          <span className="pdp-editor-dim">
            {item.width} × {item.height}
          </span>
        </h3>
        <div className="home-editor-row-actions">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={item.enabled}
              onChange={(event) => onChange({ enabled: event.target.checked })}
            />
            展示
          </label>
          <button
            type="button"
            className="text-button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            上移
          </button>
          <button
            type="button"
            className="text-button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
          >
            下移
          </button>
          <button
            type="button"
            className="text-button"
            aria-label={`删除${title}`}
            onClick={onRemove}
          >
            删除
          </button>
        </div>
      </div>

      <div className="home-editor-fields">
        <div className="home-editor-media">
          <div className="home-editor-preview">
            {preview && preview !== broken ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" onError={() => setBroken(preview)} />
            ) : (
              <span>{broken === preview && broken ? "图片加载失败" : "尚未设置图片"}</span>
            )}
          </div>
          <div className="home-editor-media-actions">
            <label className="button home-editor-upload">
              上传图片
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                aria-label={`${title}上传图片`}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) onUpload(file);
                }}
              />
            </label>
          </div>
        </div>
        <div className="home-editor-entry">
          <label>
            图片地址
            <input
              value={item.image}
              onChange={(event) => onChange({ image: event.target.value })}
              placeholder="点击左侧上传，或粘贴 https://cdn.shopify.com/…"
              maxLength={2048}
            />
          </label>
          <label>
            图片说明（Alt，用于无障碍与 SEO）
            <textarea
              rows={2}
              value={item.alt}
              maxLength={240}
              onChange={(event) => onChange({ alt: event.target.value })}
            />
          </label>
        </div>
      </div>
    </section>
  );
}

export function ProductDetailEditor({
  siteUrl,
  request,
  onSessionExpired,
}: {
  siteUrl: string;
  request: (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>;
  onSessionExpired: () => void;
}) {
  const [section, setSection] = useState<Section>("guides");
  const [published, setPublished] = useState<ProductDetailContentVersion | null>(null);
  const [draft, setDraft] = useState<ProductDetailContent | null>(null);
  const [pending, setPending] = useState<"load" | "image" | "publish" | null>("load");
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const dirty = Boolean(
    published && draft && JSON.stringify(draft) !== JSON.stringify(published.content),
  );

  const fail = useCallback(
    (err: unknown) => {
      if ((err as { name?: string }).name === "AbortError") return;
      if ((err as { status?: number }).status === 401) return onSessionExpired();
      const reason = err instanceof Error ? err.message : "操作失败，请重试。";
      setError(reason);
    },
    [onSessionExpired],
  );

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setError("");
      setNotice("");
      setPending("load");
      try {
        const data = productDetailContentVersionSchema.parse(
          await request(path, undefined, signal),
        );
        setPublished(data);
        setDraft(data.content);
        setConflict(false);
      } catch (err) {
        fail(err);
      } finally {
        if (!signal?.aborted) setPending(null);
      }
    },
    [fail, request],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = (change: (content: ProductDetailContent) => void) => {
    setDraft((previous) => {
      if (!previous) return previous;
      const next = structuredClone(previous);
      change(next);
      return next;
    });
    setNotice("");
  };

  const uploadGuide = async (
    file: File,
    apply: (upload: { image: string; width: number; height: number }) => void,
  ) => {
    setError("");
    setNotice("");
    setPending("image");
    try {
      const result = (await request(`${path}/media`, await prepareImage(file))) as {
        image: string;
        width: number;
        height: number;
      };
      apply(result);
      setNotice("图片已上传，保存发布后前台生效。");
    } catch (err) {
      fail(err);
    } finally {
      setPending(null);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || !published || !draft || !dirty || conflict) return;
    setError("");
    setNotice("");
    const parsed = productDetailContentVersionSchema.safeParse({
      revision: published.revision,
      content: draft,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const group = issue.path[1] === "specs" ? "specs" : "guides";
      setSection(group);
      const sectionLabel = group === "guides" ? "规格图模块" : "规格与运费段落";
      const row =
        issue.path[2] === "items" && typeof issue.path[3] === "number"
          ? ` · 第 ${issue.path[3] + 1} 项`
          : "";
      setError(`${sectionLabel}${row} · ${issue.message}`);
      return;
    }
    setPending("publish");
    try {
      const saved = productDetailContentVersionSchema.parse(await request(path, parsed.data));
      setPublished(saved);
      setDraft(saved.content);
      setNotice("已发布，刷新商品详情页即可查看。");
    } catch (err) {
      if ((err as { status?: number }).status === 409) setConflict(true);
      fail(err);
    } finally {
      setPending(null);
    }
  };

  if (!draft || !published) {
    return error ? (
      <div className="message error" role="alert">
        {error}
        <button type="button" onClick={() => void load()}>
          重新读取
        </button>
      </div>
    ) : (
      <p className="message" role="status">
        正在读取详情页配置…
      </p>
    );
  }

  const visiblePreviewSpecs = draft.specs.items.filter((item) => item.enabled);

  return (
    <form className="home-editor" onSubmit={(event) => void save(event)}>
      <div className="home-editor-toolbar">
        <div className="home-editor-nav" role="group" aria-label="详情页配置分组">
          {sections.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={section === key}
              onClick={() => setSection(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="home-editor-actions">
          <span className="home-editor-status">
            {conflict
              ? "线上版本已更新"
              : pending === "publish"
                ? "正在发布…"
                : pending === "image"
                  ? "正在上传图片…"
                  : dirty
                    ? "有未发布改动"
                    : `已发布版本 v${published.revision}`}
          </span>
          {dirty && (
            <button
              type="button"
              disabled={Boolean(pending)}
              onClick={() => {
                setDraft(published.content);
                setError("");
                setNotice("");
              }}
            >
              放弃修改
            </button>
          )}
          {conflict && (
            <button type="button" disabled={Boolean(pending)} onClick={() => void load()}>
              重新读取线上版本
            </button>
          )}
          <button
            type="submit"
            className="primary"
            disabled={Boolean(pending) || !dirty || conflict}
          >
            保存并发布
          </button>
        </div>
      </div>

      {error && (
        <div className="message error" role="alert">
          {error}
          <button type="button" onClick={() => setError("")} aria-label="关闭错误">
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="message" role="status">
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="关闭提示">
            ×
          </button>
        </div>
      )}

      <fieldset className="home-editor-panel" disabled={Boolean(pending)}>
        <legend>{sections.find(([key]) => key === section)?.[1]}</legend>

        {section === "guides" && (
          <>
            <section className="home-editor-row" aria-label="规格图显示与来源设置">
              <div className="home-editor-row-heading">
                <h3>显示控制与图片来源</h3>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={draft.guides.enabled}
                    onChange={(event) =>
                      edit((content) => {
                        content.guides.enabled = event.target.checked;
                      })
                    }
                  />
                  展示规格图模块
                </label>
              </div>

              {!draft.guides.enabled ? (
                <p className="home-editor-help">
                  已关闭规格图模块：前台所有商品详情页均不展示尺码图和材质图，也不会向 Shopify
                  额外请求规格图。
                </p>
              ) : (
                <>
                  <div className="pdp-editor-radios" role="radiogroup" aria-label="规格图来源">
                    <label className="pdp-editor-radio">
                      <input
                        type="radio"
                        name="guide-source"
                        checked={draft.guides.source === "shopify"}
                        onChange={() =>
                          edit((content) => {
                            content.guides.source = "shopify";
                          })
                        }
                      />
                      <span>
                        <strong>跟随 Shopify 商品图（默认）</strong>
                        <small>
                          按现网方式自动读取每个商品在 Shopify 的 size_guide / materials_guide
                          元字段或默认附图。
                        </small>
                      </span>
                    </label>
                    <label className="pdp-editor-radio">
                      <input
                        type="radio"
                        name="guide-source"
                        checked={draft.guides.source === "custom"}
                        onChange={() =>
                          edit((content) => {
                            content.guides.source = "custom";
                          })
                        }
                      />
                      <span>
                        <strong>使用后台统一规格图</strong>
                        <small>
                          在下方统一上传或维护规格图，作用于所有常规公仔详情页（周边与预告款不受影响）。
                        </small>
                      </span>
                    </label>
                  </div>

                  {draft.guides.source === "shopify" && (
                    <p className="home-editor-help">
                      当前由 Shopify
                      自动下发各商品规格图。如需在独立站后台统一替换尺码图与材质图，请切换到「使用后台统一规格图」。
                    </p>
                  )}
                </>
              )}
            </section>

            {draft.guides.enabled && draft.guides.source === "custom" && (
              <>
                <div className="home-editor-hero-tools">
                  <p className="home-editor-help">
                    最多可配置 {maxGuideItems}{" "}
                    张规格图，建议使用比例一致的竖图或方图（上传后自动转为 WebP 并记录原始宽高）。
                  </p>
                  <button
                    type="button"
                    disabled={draft.guides.items.length >= maxGuideItems}
                    onClick={() =>
                      edit((content) => {
                        content.guides.items.push({
                          id: nextId("guide", content.guides.items),
                          image: "",
                          alt: "",
                          width: 1080,
                          height: 1350,
                          enabled: true,
                        });
                      })
                    }
                  >
                    新增规格图
                  </button>
                </div>

                {draft.guides.items.map((item, index) => (
                  <GuideImageCard
                    key={item.id}
                    item={item}
                    index={index}
                    total={draft.guides.items.length}
                    siteUrl={siteUrl}
                    onChange={(patch) =>
                      edit((content) => {
                        Object.assign(content.guides.items[index], patch);
                      })
                    }
                    onUpload={(file) =>
                      void uploadGuide(file, (uploaded) =>
                        edit((content) => {
                          Object.assign(content.guides.items[index], uploaded);
                        }),
                      )
                    }
                    onMove={(delta) =>
                      edit((content) => {
                        const target = index + delta;
                        if (target < 0 || target >= content.guides.items.length) return;
                        const [moved] = content.guides.items.splice(index, 1);
                        content.guides.items.splice(target, 0, moved);
                      })
                    }
                    onRemove={() =>
                      edit((content) => {
                        content.guides.items.splice(index, 1);
                      })
                    }
                  />
                ))}
              </>
            )}
          </>
        )}

        {section === "specs" && (
          <>
            <section className="home-editor-row" aria-label="段落展示方式">
              <div className="home-editor-row-heading">
                <h3>段落展示方式</h3>
                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    edit((content) => {
                      content.specs = defaultProductDetailContent().specs;
                    })
                  }
                >
                  恢复官方默认文案
                </button>
              </div>
              <div
                className="pdp-editor-radios pdp-editor-radios-3"
                role="radiogroup"
                aria-label="段落展示状态"
              >
                {(
                  [
                    ["hidden", "不展示", "前台详情页隐藏整个规格与运费段落"],
                    ["collapsed", "展示 · 默认折叠", "默认收起，用户点击展开（爬虫可完整抓取）"],
                    ["expanded", "展示 · 默认展开", "进入商品页直接展开全部文字规格"],
                  ] as const
                ).map(([value, title, desc]) => (
                  <label className="pdp-editor-radio" key={value}>
                    <input
                      type="radio"
                      name="specs-display"
                      checked={draft.specs.display === value}
                      onChange={() =>
                        edit((content) => {
                          content.specs.display = value;
                        })
                      }
                    />
                    <span>
                      <strong>{title}</strong>
                      <small>{desc}</small>
                    </span>
                  </label>
                ))}
              </div>

              {draft.specs.display !== "hidden" && (
                <>
                  <div className="home-editor-entry" style={{ marginTop: 14 }}>
                    <label>
                      段落标题
                      <input
                        value={draft.specs.heading}
                        maxLength={100}
                        onChange={(event) =>
                          edit((content) => {
                            content.specs.heading = event.target.value;
                          })
                        }
                      />
                    </label>
                  </div>

                  <div className="pdp-editor-preview" aria-label="前台展示预览">
                    <div className="pdp-editor-preview-head">
                      <span>{draft.specs.heading || "Details, sizing & shipping"}</span>
                      <span aria-hidden="true">
                        {draft.specs.display === "expanded" ? "×" : "＋"}
                      </span>
                    </div>
                    {draft.specs.display === "expanded" ? (
                      visiblePreviewSpecs.length ? (
                        <dl className="pdp-editor-preview-list">
                          {visiblePreviewSpecs.map((item) => (
                            <div key={item.id}>
                              <dt>{item.label || "（未填名称）"}</dt>
                              <dd>
                                {item.body || "（未填正文）"}
                                {item.linkLabel ? ` [${item.linkLabel}]` : ""}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="home-editor-help">
                          当前没有开启任何条目，前台将不展示该段落。
                        </p>
                      )
                    ) : (
                      <p className="home-editor-help">
                        默认折叠状态：前台仅显示上方标题与“＋”，点击后展开{" "}
                        {visiblePreviewSpecs.length} 条内容。
                      </p>
                    )}
                  </div>
                </>
              )}
            </section>

            {draft.specs.display !== "hidden" && (
              <>
                <div className="home-editor-hero-tools">
                  <p className="home-editor-help">
                    最多可配置 {maxSpecItems} 条说明，每条可单独开关展示或附带站内/HTTPS 链接。
                  </p>
                  <button
                    type="button"
                    disabled={draft.specs.items.length >= maxSpecItems}
                    onClick={() =>
                      edit((content) => {
                        content.specs.items.push({
                          id: nextId("spec", content.specs.items),
                          label: "",
                          body: "",
                          linkLabel: "",
                          linkHref: "",
                          enabled: true,
                        });
                      })
                    }
                  >
                    新增条目
                  </button>
                </div>

                {draft.specs.items.map((item: ProductDetailSpecItem, index) => {
                  const rowName = `条目 ${index + 1}`;
                  const update = (patch: Partial<ProductDetailSpecItem>) =>
                    edit((content) => {
                      Object.assign(content.specs.items[index], patch);
                    });
                  return (
                    <section className="home-editor-row" key={item.id} aria-label={rowName}>
                      <div className="home-editor-row-heading">
                        <h3>
                          {rowName}
                          {item.label ? ` · ${item.label}` : ""}
                        </h3>
                        <div className="home-editor-row-actions">
                          <label className="checkbox">
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={(event) => update({ enabled: event.target.checked })}
                            />
                            展示
                          </label>
                          <button
                            type="button"
                            className="text-button"
                            disabled={index === 0}
                            onClick={() =>
                              edit((content) => {
                                const [moved] = content.specs.items.splice(index, 1);
                                content.specs.items.splice(index - 1, 0, moved);
                              })
                            }
                          >
                            上移
                          </button>
                          <button
                            type="button"
                            className="text-button"
                            disabled={index === draft.specs.items.length - 1}
                            onClick={() =>
                              edit((content) => {
                                const [moved] = content.specs.items.splice(index, 1);
                                content.specs.items.splice(index + 1, 0, moved);
                              })
                            }
                          >
                            下移
                          </button>
                          <button
                            type="button"
                            className="text-button"
                            aria-label={`删除${rowName}`}
                            onClick={() =>
                              edit((content) => {
                                content.specs.items.splice(index, 1);
                              })
                            }
                          >
                            删除
                          </button>
                        </div>
                      </div>

                      <div className="home-editor-entry">
                        <label>
                          条目名称
                          <input
                            value={item.label}
                            maxLength={80}
                            placeholder="例如 Dimensions / Shipping"
                            onChange={(event) => update({ label: event.target.value })}
                          />
                        </label>
                        <label>
                          条目说明
                          <textarea
                            rows={2}
                            value={item.body}
                            maxLength={600}
                            placeholder="填写展示给买家和搜索引擎的说明文字"
                            onChange={(event) => update({ body: event.target.value })}
                          />
                        </label>
                        <div className="pdp-editor-link-pair">
                          <label>
                            附加链接文字（选填）
                            <input
                              value={item.linkLabel}
                              maxLength={80}
                              placeholder="例如 Shipping & FAQs"
                              onChange={(event) => update({ linkLabel: event.target.value })}
                            />
                          </label>
                          <label>
                            附加链接地址（选填）
                            <input
                              value={item.linkHref}
                              maxLength={2048}
                              placeholder="/faq 或 https://…"
                              onChange={(event) => update({ linkHref: event.target.value })}
                            />
                          </label>
                        </div>
                      </div>
                    </section>
                  );
                })}
              </>
            )}
          </>
        )}
      </fieldset>
    </form>
  );
}
