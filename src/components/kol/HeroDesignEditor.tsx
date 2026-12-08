"use client";

import { useId, useState } from "react";
import { CustomHeroBanner } from "@/components/home/CustomHeroBanner";
import {
  bannerDesignSchema,
  bannerLayouts,
  bannerPositions,
  bannerProfileFor,
  hexBannerColor,
  type BannerDevice,
  type BannerProfile,
  type BannerLayout,
} from "@/lib/hero-design";
import {
  getHeroPreset,
  homeMediaPrefix,
  isHomeDestination,
  isHomeImageSource,
  type HomeContent,
  type HomeHeroSlide,
} from "@/lib/home-content";

type Design = NonNullable<HomeHeroSlide["design"]>;
type TextLayer = "heading" | "supporting";
type EditorTab = "Layout" | "Images" | "Copy";

function initialDesign(slide: HomeHeroSlide, promotion: HomeContent["promotion"]): Design {
  const preset = getHeroPreset(slide.id);
  const inherited = preset?.image === slide.image ? preset : undefined;
  const [heading, ...supporting] = inherited?.text?.en.split("\n") ?? [];
  const tone = inherited?.dark ? "light" : "dark";
  return bannerDesignSchema.parse({
    heading: inherited?.title?.en ?? (inherited?.promo ? promotion.title : heading) ?? "",
    supporting:
      inherited?.subtitle?.en ?? (inherited?.promo ? promotion.kicker : supporting.join("\n")),
    desktop: { layout: inherited ? "overlay" : "image", tone },
    mobile: { tone },
  });
}

const positions = (Object.keys(bannerPositions) as (keyof typeof bannerPositions)[]).map(
  (value) => [value, value.replaceAll("-", " ").replace(/^./, (c) => c.toUpperCase())] as const,
);
const fonts = [
  ["sans", "OFFY Sans"],
  ["serif", "Editorial Serif"],
  ["mono", "Mono"],
] as const;
const weights = [
  [400, "Regular"],
  [500, "Medium"],
  [600, "Semibold"],
  [700, "Bold"],
] as const;

function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => {
          const option = options.find(([key]) => String(key) === event.currentTarget.value);
          if (option) onChange(option[0]);
        }}
      >
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Slider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  unit = "%",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  unit?: string;
}) {
  return (
    <label>
      <span>
        {label}{" "}
        <span className="muted" aria-hidden="true">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        aria-valuetext={`${value}${unit}`}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  );
}

function layoutOptions(device: BannerDevice) {
  const layouts = Object.entries(bannerLayouts) as [BannerProfile["layout"], string][];
  return device === "desktop"
    ? layouts
    : ([["inherit", "Use desktop layout"], ...layouts.filter(([key]) => key !== "split")] as const);
}

export function HeroDesignEditor({
  slide,
  promotion,
  siteUrl,
  templates,
  onChange,
  onDuplicate,
  onSaveLayout,
  onUpload,
}: {
  slide: HomeHeroSlide;
  promotion: HomeContent["promotion"];
  siteUrl: string;
  templates: readonly BannerLayout[];
  onChange: (design: HomeHeroSlide["design"]) => void;
  onDuplicate: (design: Design) => void;
  onSaveLayout: (layout: BannerLayout) => void;
  onUpload: (file: File, onSuccess: (source: string) => void) => void;
}) {
  const [device, setDevice] = useState<BannerDevice>("desktop");
  const [tab, setTab] = useState<EditorTab>("Layout");
  const [layer, setLayer] = useState<TextLayer>("heading");
  const [advanced, setAdvanced] = useState(false);
  const [drag, setDrag] = useState(false);
  const [layoutName, setLayoutName] = useState("");
  const [selectedLayout, setSelectedLayout] = useState("");
  const [layoutError, setLayoutError] = useState("");
  const layoutId = useId();
  const buttonHelpId = useId();
  const design = slide.design ?? initialDesign(slide, promotion);
  const profile = design[device];
  const styleKey = layer === "heading" ? "headingStyle" : "supportingStyle";
  const text = profile[styleKey];
  const overlay = bannerProfileFor(design, device).layout === "overlay";
  const previewImage = (device === "mobile" && design.mobileImage?.trim()) || slide.image.trim();
  const resolvedImage = !isHomeImageSource(previewImage)
    ? null
    : previewImage.startsWith(homeMediaPrefix)
      ? `/api/admin/kol/home-config/media/${previewImage.slice(homeMediaPrefix.length)}`
      : new URL(previewImage, siteUrl).href;

  const edit = (change: (next: Design) => void) => {
    const next = structuredClone(design);
    change(next);
    onChange(next);
  };
  const setText = (value: Partial<typeof text>) =>
    edit((next) => {
      Object.assign(next[device][styleKey], value);
    });
  const resetPoints = (target: typeof profile) => {
    delete target.headingStyle.point;
    delete target.supportingStyle.point;
    delete target.buttonPoint;
  };
  const chosenLayout = templates.find(({ name }) => name === selectedLayout) ?? templates[0];

  function saveLayout() {
    const name = layoutName.trim();
    if (!name || templates.some((layout) => layout.name.toLowerCase() === name.toLowerCase())) {
      setLayoutError(name ? "已有同名版式。" : "请填写版式名称。");
      return;
    }
    onSaveLayout({ name, desktop: design.desktop, mobile: design.mobile });
    setSelectedLayout(name);
    setLayoutName("");
    setLayoutError("");
  }

  return (
    <div className="hero-design-panel">
      <div className="hero-design-toolbar">
        <div className="home-editor-nav" role="group" aria-label="Banner preview device">
          {(["desktop", "mobile"] as const).map((target) => (
            <button
              key={target}
              type="button"
              aria-pressed={device === target}
              onClick={() => {
                setDevice(target);
                setDrag(false);
              }}
            >
              {target === "desktop" ? "Desktop" : "Mobile"}
            </button>
          ))}
        </div>
        <div className="home-editor-nav">
          <button
            type="button"
            aria-pressed={advanced}
            onClick={() => {
              setAdvanced(!advanced);
              setDrag(false);
            }}
          >
            Advanced
          </button>
          {slide.design && (
            <button type="button" className="text-button" onClick={() => onChange(undefined)}>
              恢复原版式
            </button>
          )}
        </div>
      </div>
      <div className="hero-design-workspace">
        <div className="hero-design-controls">
          <div className="home-editor-nav" role="group" aria-label="Banner settings">
            {(["Layout", "Images", "Copy"] as const).map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={tab === name}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {tab === "Layout" && (
            <>
              <fieldset className="hero-design-layouts">
                <legend>Layout</legend>
                {layoutOptions(device).map(([layout, text]) => (
                  <label key={layout} className="hero-design-layout">
                    <input
                      type="radio"
                      name={layoutId}
                      value={layout}
                      checked={layout === profile.layout}
                      onChange={() =>
                        edit((next) => {
                          if (device === "mobile") next.mobile.layout = layout;
                          else if (layout !== "inherit") next.desktop.layout = layout;
                        })
                      }
                    />
                    <span
                      className="hero-design-layout-icon"
                      data-kind={layout}
                      aria-hidden="true"
                    />
                    {text}
                  </label>
                ))}
              </fieldset>
              {bannerProfileFor(design, device).layout !== "image" && (
                <>
                  <Select
                    label="Content position"
                    value={profile.anchor}
                    options={positions}
                    onChange={(anchor) =>
                      edit((next) => {
                        next[device].anchor = anchor;
                        resetPoints(next[device]);
                      })
                    }
                  />
                  <Select
                    label="Text theme"
                    value={profile.tone}
                    options={[
                      ["dark", "Dark text"],
                      ["light", "Light text"],
                    ]}
                    onChange={(tone) =>
                      edit((next) => {
                        next[device].tone = tone;
                      })
                    }
                  />
                  <Slider
                    label="Content width"
                    min={35}
                    value={profile.width}
                    onChange={(width) =>
                      edit((next) => {
                        next[device].width = width;
                      })
                    }
                  />
                  {overlay && (
                    <Slider
                      label="Image overlay"
                      max={85}
                      value={profile.scrim}
                      onChange={(scrim) =>
                        edit((next) => {
                          next[device].scrim = scrim;
                        })
                      }
                    />
                  )}
                </>
              )}
            </>
          )}
          {tab === "Images" && (
            <>
              {device === "mobile" && (
                <>
                  <label>
                    Mobile image URL
                    <input
                      value={design.mobileImage ?? ""}
                      maxLength={2048}
                      placeholder="Use desktop image"
                      onChange={(event) =>
                        edit((next) => {
                          next.mobileImage = event.target.value || undefined;
                        })
                      }
                    />
                  </label>
                  <label className="button home-editor-upload">
                    上传手机图
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      aria-label="Upload mobile image"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file)
                          onUpload(file, (src) =>
                            edit((next) => {
                              next.mobileImage = src;
                            }),
                          );
                      }}
                    />
                  </label>
                  <Select
                    label="Mobile aspect ratio"
                    value={design.mobile.aspect}
                    options={[
                      ["wide", "Landscape · 16:10"],
                      ["portrait", "Portrait · 3:4"],
                    ]}
                    onChange={(aspect) =>
                      edit((next) => {
                        next.mobile.aspect = aspect;
                      })
                    }
                  />
                </>
              )}
              <Select
                label="Image fit"
                value={profile.fit}
                options={[
                  ["contain", "Show full image"],
                  ["cover", "Fill frame"],
                ]}
                onChange={(fit) =>
                  edit((next) => {
                    next[device].fit = fit;
                  })
                }
              />
              {profile.fit === "cover" && (
                <>
                  <Slider
                    label="Horizontal focus"
                    value={profile.focusX}
                    onChange={(focusX) =>
                      edit((next) => {
                        next[device].focusX = focusX;
                      })
                    }
                  />
                  <Slider
                    label="Vertical focus"
                    value={profile.focusY}
                    onChange={(focusY) =>
                      edit((next) => {
                        next[device].focusY = focusY;
                      })
                    }
                  />
                </>
              )}
            </>
          )}
          {tab === "Copy" && (
            <>
              <div className="home-editor-nav" role="group" aria-label="Text layer">
                <button
                  type="button"
                  aria-pressed={layer === "heading"}
                  onClick={() => setLayer("heading")}
                >
                  Heading
                </button>
                <button
                  type="button"
                  aria-pressed={layer === "supporting"}
                  onClick={() => setLayer("supporting")}
                >
                  Supporting text
                </button>
              </div>
              <label>
                {layer === "heading" ? "Heading" : "Supporting text"}
                <textarea
                  value={design[layer]}
                  maxLength={layer === "heading" ? 160 : 320}
                  rows={2}
                  onChange={(event) =>
                    edit((next) => {
                      next[layer] = event.target.value;
                    })
                  }
                />
              </label>
              <div className="hero-design-pair">
                <Select
                  label="Font"
                  value={text.font}
                  options={fonts}
                  onChange={(font) => setText({ font })}
                />
                <Select
                  label="Weight"
                  value={text.weight}
                  options={weights}
                  onChange={(weight) => setText({ weight })}
                />
              </div>
              <Slider
                label="Font size"
                min={12}
                value={text.size}
                unit="px"
                onChange={(size) => setText({ size })}
              />
              <div className="hero-design-pair">
                <label>
                  Text color
                  <span className="hero-design-color">
                    <input
                      type="color"
                      aria-label="Choose text color"
                      value={
                        hexBannerColor.test(text.color)
                          ? text.color
                          : profile.tone === "light"
                            ? "#fcf9f5"
                            : "#1d1915"
                      }
                      onChange={(event) => setText({ color: event.target.value })}
                    />
                    <input
                      aria-label="Text color"
                      value={text.color}
                      maxLength={7}
                      placeholder="Theme"
                      onChange={(event) => setText({ color: event.target.value })}
                    />
                  </span>
                </label>
                <Select
                  label="Alignment"
                  value={text.align}
                  options={[
                    ["left", "Left"],
                    ["center", "Center"],
                    ["right", "Right"],
                  ]}
                  onChange={(align) => setText({ align })}
                />
              </div>
              {overlay && (
                <Select
                  label="Text position"
                  value={text.position}
                  options={[["group", "Use content position"], ...positions]}
                  onChange={(position) => setText({ position, point: undefined })}
                />
              )}
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={design.showButton}
                  onChange={(event) =>
                    edit((next) => {
                      next.showButton = event.target.checked;
                    })
                  }
                />
                Show button
              </label>
              {design.showButton && (
                <div>
                  <label>
                    Button label
                    <input
                      value={design.buttonLabel}
                      maxLength={28}
                      aria-describedby={buttonHelpId}
                      onChange={(event) =>
                        edit((next) => {
                          next.buttonLabel = event.target.value;
                        })
                      }
                    />
                  </label>
                  <p className="muted" id={buttonHelpId}>
                    使用这张 Banner 的跳转链接。
                  </p>
                </div>
              )}
            </>
          )}
          {advanced && (
            <div className="hero-design-library">
              <strong>Saved layouts</strong>
              {chosenLayout && (
                <div className="hero-design-inline">
                  <select
                    aria-label="Saved layouts"
                    value={chosenLayout.name}
                    onChange={(event) => setSelectedLayout(event.target.value)}
                  >
                    {templates.map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      edit((next) => {
                        next.desktop = structuredClone(chosenLayout.desktop);
                        next.mobile = structuredClone(chosenLayout.mobile);
                      })
                    }
                  >
                    套用
                  </button>
                </div>
              )}
              <div className="hero-design-inline">
                <input
                  aria-label="Layout name"
                  placeholder="Layout name"
                  value={layoutName}
                  maxLength={45}
                  onChange={(event) => setLayoutName(event.target.value)}
                />
                <button type="button" disabled={templates.length >= 30} onClick={saveLayout}>
                  存为版式
                </button>
              </div>
              {layoutError && (
                <p className="message error" role="alert">
                  {layoutError}
                </p>
              )}
              <button type="button" onClick={() => onDuplicate(design)}>
                复制 Banner
              </button>
            </div>
          )}
        </div>
        <section className="hero-design-preview" data-device={device} aria-label="Banner preview">
          <div className="hero-design-preview-heading">
            <strong>实时预览</strong>
            {advanced && overlay && (
              <div className="home-editor-nav">
                <button type="button" aria-pressed={drag} onClick={() => setDrag(!drag)}>
                  拖拽定位
                </button>
                <button type="button" onClick={() => edit((next) => resetPoints(next[device]))}>
                  恢复预设位置
                </button>
              </div>
            )}
          </div>
          <div className="hero-design-artboard">
            <CustomHeroBanner
              design={design}
              image={slide.image}
              alt={slide.alt}
              hasDestination={isHomeDestination(slide.href.trim())}
              preview={{
                image: resolvedImage,
                device,
                onMove:
                  drag && advanced
                    ? (layers, point) =>
                        edit((next) => {
                          const target = next[device];
                          for (const active of layers) {
                            if (active === "button") target.buttonPoint = point;
                            else
                              target[
                                active === "heading" ? "headingStyle" : "supportingStyle"
                              ].point = point;
                          }
                        })
                    : undefined,
              }}
            />
          </div>
          {drag && overlay && <p className="muted">拖动文字块，或聚焦后用方向键定位。</p>}
        </section>
      </div>
    </div>
  );
}
