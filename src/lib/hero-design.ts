import { z } from "zod";

export const bannerLayouts = {
  image: "Image only",
  overlay: "Text over image",
  caption: "Image above text",
  split: "Side by side",
} as const;
export const bannerPositions = {
  "top-left": [0, 0],
  "top-center": [50, 0],
  "top-right": [100, 0],
  "middle-left": [0, 50],
  center: [50, 50],
  "middle-right": [100, 50],
  "bottom-left": [0, 100],
  "bottom-center": [50, 100],
  "bottom-right": [100, 100],
} as const;
export const bannerFonts = {
  sans: "Arial, 'PingFang SC', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'SFMono-Regular', Menlo, monospace",
} as const;

export const hexBannerColor = /^#[0-9a-f]{6}$/i;
const percent = z.number().min(0).max(100);
const pointSchema = z.strictObject({ x: percent, y: percent });
const position = z.enum(Object.keys(bannerPositions) as (keyof typeof bannerPositions)[]);
const fontSize = z.number().int().min(12).max(100);
const headingStyle = z.strictObject({
  font: z.enum(Object.keys(bannerFonts) as (keyof typeof bannerFonts)[]).default("sans"),
  color: z
    .string()
    .trim()
    .refine((value) => !value || hexBannerColor.test(value), "请输入 6 位十六进制颜色"),
  size: fontSize.default(58),
  weight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)]).default(600),
  align: z.enum(["left", "center", "right"]).default("left"),
  position: z.union([z.literal("group"), position]).default("group"),
  point: pointSchema.optional(),
});
const supportingStyle = headingStyle.extend({
  size: fontSize.default(21),
  weight: headingStyle.shape.weight.default(400),
});
const profileSchema = z.strictObject({
  layout: z.enum(Object.keys(bannerLayouts) as (keyof typeof bannerLayouts)[]).default("overlay"),
  tone: z.enum(["light", "dark"]).default("dark"),
  anchor: position.default("bottom-left"),
  width: z.number().min(35).max(100).default(88),
  scrim: z.number().min(0).max(85).default(45),
  fit: z.enum(["contain", "cover"]).default("contain"),
  focusX: percent.default(50),
  focusY: percent.default(50),
  headingStyle: headingStyle.prefault({ color: "" }),
  supportingStyle: supportingStyle.prefault({ color: "" }),
  buttonPoint: pointSchema.optional(),
});
const mobileProfileSchema = profileSchema.extend({
  layout: z.union([z.literal("inherit"), profileSchema.shape.layout]).default("inherit"),
  aspect: z.enum(["wide", "portrait"]).default("wide"),
  width: profileSchema.shape.width.default(92),
  headingStyle: headingStyle.prefault({ color: "", size: 31 }),
  supportingStyle: supportingStyle.prefault({ color: "", size: 15 }),
});
const responsiveStyles = {
  desktop: profileSchema.prefault({}),
  mobile: mobileProfileSchema.prefault({}),
};
export const bannerDesignSchema = z.strictObject({
  heading: z.string().trim().max(160).default(""),
  supporting: z.string().trim().max(320).default(""),
  showButton: z.boolean().default(false),
  buttonLabel: z.string().trim().max(28).default(""),
  ...responsiveStyles,
});
export const bannerLayoutLibrarySchema = z
  .array(z.strictObject({ name: z.string().trim().min(1).max(45), ...responsiveStyles }))
  .max(30);

export type BannerDesign = z.infer<typeof bannerDesignSchema>;
export type BannerLayout = z.infer<typeof bannerLayoutLibrarySchema>[number];
export type BannerDevice = "desktop" | "mobile";
export type BannerProfile = z.infer<typeof profileSchema>;
export type BannerPoint = z.infer<typeof pointSchema>;
export type BannerLayer = "heading" | "supporting" | "button";

export function bannerAnchor(position: keyof typeof bannerPositions): BannerPoint {
  const [x, y] = bannerPositions[position];
  return { x, y };
}

export function bannerProfileFor(design: BannerDesign, device: BannerDevice): BannerProfile {
  if (device === "desktop") return design.desktop;
  const profile = design.mobile;
  const layout = profile.layout === "inherit" ? design.desktop.layout : profile.layout;
  return { ...profile, layout: layout === "split" ? "caption" : layout };
}
