"use client";

import { getImageProps } from "next/image";
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type RefObject,
} from "react";
import {
  bannerAnchor,
  bannerFonts,
  bannerProfileFor,
  hexBannerColor,
  type BannerDesign,
  type BannerDevice,
  type BannerLayer,
  type BannerPoint,
  type BannerProfile,
} from "@/lib/hero-design";
import styles from "./CustomHeroBanner.module.css";

type MoveLayers = (layers: BannerLayer[], point: BannerPoint) => void;
type TextStyle = BannerProfile["headingStyle"];
type CopyGroup = {
  point: BannerPoint;
  items: { key: BannerLayer; text: string; style?: TextStyle }[];
};

const mobileMedia = "(max-width: 767px)";
const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function copyGroups(design: BannerDesign, profile: BannerProfile, button: string) {
  const groups: CopyGroup[] = [];
  const groupPoint =
    (design.heading.trim() && profile.headingStyle.position === "group"
      ? profile.headingStyle.point
      : undefined) ??
    (design.supporting.trim() && profile.supportingStyle.position === "group"
      ? profile.supportingStyle.point
      : undefined);
  const items = [
    { key: "heading", text: design.heading, style: profile.headingStyle },
    { key: "supporting", text: design.supporting, style: profile.supportingStyle },
    { key: "button", text: button, style: undefined },
  ] as const;
  for (const item of items) {
    if (!item.text.trim()) continue;
    const anchor =
      !item.style || item.style.position === "group" ? profile.anchor : item.style.position;
    const point =
      (item.key === "button" ? (profile.buttonPoint ?? groupPoint) : item.style?.point) ??
      bannerAnchor(anchor);
    const group = groups.find(({ point: other }) => other.x === point.x && other.y === point.y);
    if (group) group.items.push(item);
    else groups.push({ point, items: [item] });
  }
  return groups;
}

function positionBounds(node: HTMLElement, point: BannerPoint, width: number, height: number) {
  const x = ((width - node.offsetWidth) * point.x) / 100;
  const y = ((height - node.offsetHeight) * point.y) / 100;
  return { x, y, right: x + node.offsetWidth, bottom: y + node.offsetHeight };
}

function intersects(a: ReturnType<typeof positionBounds>, b: ReturnType<typeof positionBounds>) {
  return a.x < b.right + 4 && a.right + 4 > b.x && a.y < b.bottom + 4 && a.bottom + 4 > b.y;
}

function stageSize(copy: HTMLElement, photo: HTMLElement) {
  const padding = Number.parseFloat(getComputedStyle(copy).paddingLeft) || 0;
  return { width: copy.clientWidth - padding * 2, height: photo.clientHeight - padding * 2 };
}

function BannerCopy({
  design,
  profile,
  device,
  button,
  photo,
  className,
  onMove,
}: {
  design: BannerDesign;
  profile: BannerProfile;
  device: BannerDevice;
  button: string;
  photo: RefObject<HTMLDivElement | null>;
  className?: string;
  onMove?: MoveLayers;
}) {
  const copy = useRef<HTMLDivElement>(null);
  const blocks = useRef<(HTMLDivElement | null)[]>([]);
  const drag = useRef<{ id: number; start: BannerPoint; point: BannerPoint } | null>(null);
  const [stacked, setStacked] = useState(false);
  const groups = copyGroups(design, profile, button);
  const overlay = profile.layout === "overlay";
  const canMove = Boolean(onMove && overlay && !stacked);

  useLayoutEffect(() => {
    const root = copy.current;
    const image = photo.current;
    if (!overlay || !root || !image) return;
    const checkFit = () => {
      if (!root.clientWidth || !image.clientHeight) return;
      const { width, height } = stageSize(root, image);
      const bounds = groups.flatMap((group, index) => {
        const node = blocks.current[index];
        return node ? [positionBounds(node, group.point, width, height)] : [];
      });
      setStacked(
        bounds.some(
          (bound, index) =>
            bound.bottom - bound.y > height ||
            bounds.slice(0, index).some((other) => intersects(bound, other)),
        ),
      );
    };
    checkFit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(checkFit);
    observer.observe(image);
    for (const node of blocks.current) {
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  });

  function move(index: number, point: BannerPoint) {
    const block = blocks.current[index];
    if (!onMove || !block || !copy.current || !photo.current) return;
    const bounded = {
      x: Math.round(Math.max(0, Math.min(100, point.x)) * 10) / 10,
      y: Math.round(Math.max(0, Math.min(100, point.y)) * 10) / 10,
    };
    const { width, height } = stageSize(copy.current, photo.current);
    const next = positionBounds(block, bounded, width, height);
    if (
      groups.some((group, i) => {
        const other = blocks.current[i];
        return (
          i !== index &&
          other &&
          intersects(next, positionBounds(other, group.point, width, height))
        );
      })
    )
      return;
    onMove(
      groups[index].items.map(({ key }) => key),
      bounded,
    );
  }

  function trackPointer(event: PointerEvent<HTMLDivElement>, index: number) {
    const current = drag.current;
    if (!copy.current || !photo.current || current?.id !== event.pointerId) return;
    const { width, height } = stageSize(copy.current, photo.current);
    const dx = width - event.currentTarget.offsetWidth;
    const dy = height - event.currentTarget.offsetHeight;
    move(index, {
      x: current.point.x + (dx > 0 ? ((event.clientX - current.start.x) / dx) * 100 : 0),
      y: current.point.y + (dy > 0 ? ((event.clientY - current.start.y) / dy) * 100 : 0),
    });
  }

  if (!groups.length || profile.layout === "image") return null;
  const flow = bannerAnchor(profile.anchor).x;
  const shade = groups.every(({ point }) => point.y >= 70)
    ? "bottom"
    : groups.every(({ point }) => point.y <= 30)
      ? "top"
      : "all";
  return (
    <div
      ref={copy}
      className={`${styles.copy} ${className ?? ""}`}
      data-layout={profile.layout}
      data-tone={profile.tone}
      data-shade={shade}
      data-stacked={overlay && stacked ? "" : undefined}
      style={
        {
          "--copy-width": `${profile.width}%`,
          "--scrim": profile.scrim / 100,
          "--flow-align": flow === 0 ? "start" : flow === 100 ? "end" : "center",
        } as CSSProperties
      }
    >
      <div className={styles.copyCanvas}>
        {groups.map(({ items, point }, index) => (
          <div
            key={items[0].key}
            ref={(element) => {
              blocks.current[index] = element;
            }}
            className={styles.group}
            style={{ "--x": `${point.x}%`, "--y": `${point.y}%` } as CSSProperties}
            data-drag={canMove ? "" : undefined}
            tabIndex={canMove ? 0 : undefined}
            role={canMove ? "group" : undefined}
            aria-label={
              canMove ? `Position ${items.map(({ text }) => text).join(", ")}` : undefined
            }
            onPointerDown={
              canMove
                ? (event) => {
                    if (event.button !== 0 || drag.current) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    event.currentTarget.focus({ preventScroll: true });
                    drag.current = {
                      id: event.pointerId,
                      start: { x: event.clientX, y: event.clientY },
                      point,
                    };
                    event.preventDefault();
                  }
                : undefined
            }
            onPointerMove={canMove ? (event) => trackPointer(event, index) : undefined}
            onLostPointerCapture={
              canMove
                ? () => {
                    drag.current = null;
                  }
                : undefined
            }
            onKeyDown={
              canMove
                ? (event) => {
                    const direction = directions[event.key as keyof typeof directions];
                    if (!direction) return;
                    event.preventDefault();
                    const step = event.shiftKey ? 5 : 1;
                    move(index, {
                      x: point.x + step * direction[0],
                      y: point.y + step * direction[1],
                    });
                  }
                : undefined
            }
          >
            {items.map(({ key, text, style }) => {
              const align = style?.align ?? profile.headingStyle.align;
              if (!style)
                return (
                  <span className={styles.cta} data-banner-cta key={key} data-align={align}>
                    {text}
                  </span>
                );
              return (
                <p
                  key={key}
                  className={styles.text}
                  data-layer={key}
                  style={
                    {
                      color: hexBannerColor.test(style.color) ? style.color : undefined,
                      fontFamily: bannerFonts[style.font],
                      fontWeight: style.weight,
                      textAlign: align,
                      "--text-size": `${style.size}px`,
                      "--fluid-size": `${(style.size * 100) / (device === "mobile" ? 390 : 760)}cqw`,
                    } as CSSProperties
                  }
                >
                  {text}
                </p>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function pictureProps(src: string, alt: string, priority = false) {
  return getImageProps({
    src,
    alt,
    width: 3250,
    height: 2041,
    sizes: "100vw",
    loading: priority ? "eager" : "lazy",
    fetchPriority: priority ? "high" : undefined,
  }).props;
}

export function CustomHeroBanner({
  design,
  image,
  alt,
  hasDestination,
  priority,
  preview,
}: {
  design: BannerDesign & { mobileImage?: string };
  image: string;
  alt: string;
  hasDestination: boolean;
  priority?: boolean;
  preview?: { device: BannerDevice; image: string | null; onMove?: MoveLayers };
}) {
  const photo = useRef<HTMLDivElement>(null);
  const [brokenImage, setBrokenImage] = useState<string | null>(null);
  const button = design.showButton && hasDestination ? design.buttonLabel.trim() : "";
  const hasCopy = Boolean(design.heading.trim() || design.supporting.trim() || button);
  const device = preview?.device ?? "desktop";
  const primary = bannerProfileFor(design, device);
  const mobile = bannerProfileFor(design, "mobile");
  const split = hasCopy && primary.layout === "split";
  const responsiveImage =
    !preview && design.mobileImage ? pictureProps(design.mobileImage, alt) : null;
  const bannerStyle = {
    "--photo-column": split ? "2" : "1",
    "--columns": split ? "minmax(0, .88fr) minmax(0, 1.12fr)" : "minmax(0, 1fr)",
    "--aspect": split
      ? "auto"
      : device === "mobile" && design.mobile.aspect === "portrait"
        ? "3 / 4"
        : "3250 / 2041",
    "--photo-min-height": split ? "clamp(200px, 49cqw, 720px)" : "0px",
    "--fit": primary.fit,
    "--focus": `${primary.focusX}% ${primary.focusY}%`,
    "--mobile-aspect": design.mobile.aspect === "portrait" ? "3 / 4" : "3250 / 2041",
    "--mobile-fit": mobile.fit,
    "--mobile-focus": `${mobile.focusX}% ${mobile.focusY}%`,
  } as CSSProperties;
  return (
    <div className={styles.banner} style={bannerStyle} data-preview={preview ? "" : undefined}>
      <div className={styles.photo} ref={photo} data-hero-photo>
        {preview ? (
          preview.image && preview.image !== brokenImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview.image} alt={alt} onError={() => setBrokenImage(preview.image)} />
          ) : (
            <span>
              {brokenImage && preview.image === brokenImage ? "图片加载失败" : "图片预览"}
            </span>
          )
        ) : (
          <picture>
            {responsiveImage && (
              <source
                media={mobileMedia}
                srcSet={responsiveImage.srcSet ?? responsiveImage.src}
                sizes="100vw"
              />
            )}
            <img {...pictureProps(image, alt, priority)} alt={alt} />
          </picture>
        )}
      </div>
      <BannerCopy
        design={design}
        profile={primary}
        device={device}
        button={button}
        photo={photo}
        className={preview ? undefined : styles.desktopOnly}
        onMove={preview?.onMove}
      />
      {!preview && (
        <BannerCopy
          design={design}
          profile={mobile}
          device="mobile"
          button={button}
          photo={photo}
          className={styles.mobileOnly}
        />
      )}
    </div>
  );
}
