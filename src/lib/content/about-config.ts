import { z } from "zod";
import { aboutStory, storyArtwork, collectionLooks } from "./about-story";

export const aboutMediaPrefix = "/api/about-media/";
export const aboutImageLimit = 10 * 1024 * 1024;
export const aboutMediaId = /^[a-f0-9]{64}$/;
export const chapters = {
  "the-creator": "creator",
  "offys-world": "world",
  "gias-own-words": "reflection",
  "offy-collection": "collection",
} as const;
const descriptions = {
  "offy-illustration-pair": "OFFY illustrated with curly hair and little wings",
  "gia-about": "Gia, the creator of OFFY",
  "story-banner": "",
  "gia-story": "Gia, the creator of OFFY, on a city street",
  "offy-expressions": "Two early sketches of OFFY with sleepy and tearful expressions",
  "collection-mark": "",
  "offy-prototype": "The original OFFY character with curly hair and glasses",
  "collection-artwork": "View full-size artwork",
};
const sketches = [
  "Early OFFY character studies, expressions and outfit sketches",
  "Pencil studies of OFFY with wings and different expressions",
  "OFFY character concept collage with hand-drawn notes",
  "Curly-haired OFFY expression and character studies",
];
export type ArtName = keyof typeof descriptions;
const originals = new Map<string, { width: number; height: number }>(
  [...Object.values(storyArtwork), ...collectionLooks].map((item) => [item.file, item]),
);
const text = z.string().trim().min(1, "请填写内容").max(12000);
const paragraphs = z.array(text).min(1, "至少保留一段").max(100);
const edge = z.number().int().positive().max(10000);
const image = z
  .strictObject({ src: z.string(), width: edge, height: edge, alt: z.string().trim().max(300) })
  .refine((p) => {
    if (p.src.startsWith(aboutMediaPrefix))
      return aboutMediaId.test(p.src.slice(aboutMediaPrefix.length));
    const art = originals.get(p.src);
    return art?.width === p.width && art.height === p.height;
  }, "请重新选择图片");
const requiredImage = image.refine((pic) => !!pic.alt, "请补全图片说明或原图链接文字");
export type AboutImage = z.infer<typeof image>;
const visible = z.boolean();
const target = text.max(2048).refine((s) => {
  if (s === "/our-story" || (s.startsWith("/our-story#") && Object.hasOwn(chapters, s.slice(11))))
    return true;
  if (!s.startsWith("https://") || /[\s\\\p{Cc}]/u.test(s)) return false;
  try {
    const url = new URL(s);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}, "请选择故事页或填写完整的 HTTPS 链接");
export const aboutSchema = z
  .strictObject({
    about: z.strictObject({ title: text, paragraphs, cta: text }),
    story: z.strictObject({
      title: text,
      creatorTitle: text,
      creatorLabel: text,
      creatorIntro: text,
      creatorParagraphs: paragraphs,
      quoteLabel: text,
      quoteParagraphs: paragraphs,
      worldTitle: text,
      worldSubtitle: text,
      originParagraphs: paragraphs,
      originClosing: text,
      islandTitle: text,
      islandParagraphs: paragraphs,
      reflectionTitle: text,
      reflectionLabel: text,
      reflections: z
        .array(z.strictObject({ title: text, paragraphs }))
        .min(1)
        .max(20),
      collectionTitle: text,
      copyright: text,
      rights: text,
    }),
    links: z.strictObject({ target, back: text }),
    art: z.strictObject({
      "offy-illustration-pair": requiredImage,
      "gia-about": requiredImage,
      "story-banner": image,
      "gia-story": requiredImage,
      "offy-expressions": requiredImage,
      "collection-mark": image,
      "offy-prototype": requiredImage,
      "collection-artwork": requiredImage,
    }),
    show: z.strictObject({
      pair: visible,
      cta: visible,
      banner: visible,
      creator: visible,
      quote: visible,
      world: visible,
      sketches: visible,
      reflection: visible,
      collection: visible,
      full: visible,
    }),
    sketches: z.array(requiredImage).min(1).max(20),
    looks: z.array(requiredImage).min(1).max(60),
  })
  .refine((c) => Object.values(chapters).some((k) => c.show[k]), "故事页至少保留一个章节")
  .refine(
    (c) =>
      !c.show.cta ||
      !c.links.target.startsWith("/our-story#") ||
      c.show[chapters[c.links.target.slice(11) as keyof typeof chapters]],
    "故事按钮指向了隐藏章节，请在 About Us 中重新选择目标",
  );
export type AboutContent = z.infer<typeof aboutSchema>;
const count = z.number().int().nonnegative();
export const aboutStateSchema = z.strictObject({
  revision: count,
  version: count,
  draft: aboutSchema,
  live: aboutSchema,
});
export type AboutState = z.infer<typeof aboutStateSchema>;
export const aboutEditSchema = z.strictObject({ version: count, content: aboutSchema });
function picture(item: { file: string; width: number; height: number }, alt: string) {
  return { src: item.file, width: item.width, height: item.height, alt };
}
export function defaultAbout(): AboutContent {
  return aboutSchema.parse({
    ...aboutStory,
    links: { target: "/our-story", back: "Back to About" },
    art: Object.fromEntries(
      (Object.keys(descriptions) as ArtName[]).map((k) => [
        k,
        picture(storyArtwork[k], descriptions[k]),
      ]),
    ),
    sketches: sketches.map((alt, i) =>
      picture(storyArtwork[`sketch-${i + 1}` as keyof typeof storyArtwork], alt),
    ),
    looks: collectionLooks.map((p, i) => picture(p, "OFFY character design " + (i + 1))),
    show: {
      pair: true,
      cta: true,
      banner: true,
      creator: true,
      quote: true,
      world: true,
      sketches: true,
      reflection: true,
      collection: true,
      full: true,
    },
  });
}
