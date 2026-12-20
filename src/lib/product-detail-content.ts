import { z } from "zod";

export const productDetailMediaPrefix = "/api/product-detail-media/";
export const productDetailMediaId = /^[a-f0-9]{64}$/;
export const productDetailImageByteLimit = 900 * 1024;
export const productDetailImageMaxEdge = 2560;
export const maxGuideItems = 6;
export const maxSpecItems = 8;

function httpsUrl(value: string) {
  if (!value.startsWith("https://") || /[\\\s\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function isProductDetailDestination(value: string) {
  if (!value.startsWith("/")) return Boolean(httpsUrl(value));
  return (
    !value.startsWith("//") &&
    !/[\\\s\u0000-\u001f\u007f]/.test(value) &&
    !new URL(value, "https://offy.invalid").pathname.startsWith("//")
  );
}

export function isProductDetailImageSource(value: string) {
  if (value.startsWith(productDetailMediaPrefix))
    return productDetailMediaId.test(value.slice(productDetailMediaPrefix.length));
  if (/^\/assets\/(?:[\w-]+\/)*[\w.-]+\.(?:avif|jpe?g|png|webp)$/i.test(value)) return true;
  const url = httpsUrl(value);
  return url?.hostname === "cdn.shopify.com" && !url.port;
}

const itemIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9-]+$/);

const guideImageSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => !value || isProductDetailImageSource(value),
    "请上传图片或填写有效的 Shopify CDN 图片地址",
  );

const optionalHrefSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => !value || isProductDetailDestination(value), "请输入站内路径或 HTTPS 链接");

const guideItemSchema = z.strictObject({
  id: itemIdSchema,
  image: guideImageSchema,
  alt: z.string().trim().max(240),
  width: z.number().int().min(100).max(8000).default(1080),
  height: z.number().int().min(100).max(8000).default(1350),
  enabled: z.boolean(),
});

const specItemSchema = z.strictObject({
  id: itemIdSchema,
  label: z.string().trim().max(80),
  body: z.string().trim().max(600),
  linkLabel: z.string().trim().max(80),
  linkHref: optionalHrefSchema,
  enabled: z.boolean(),
});

export const productDetailContentSchema = z
  .strictObject({
    guides: z.strictObject({
      enabled: z.boolean(),
      source: z.enum(["shopify", "custom"]),
      items: z.array(guideItemSchema).max(maxGuideItems),
    }),
    specs: z.strictObject({
      display: z.enum(["hidden", "collapsed", "expanded"]),
      heading: z.string().trim().max(100),
      items: z.array(specItemSchema).max(maxSpecItems),
    }),
  })
  .superRefine((content, context) => {
    const guideIds = new Set<string>();
    content.guides.items.forEach((item, index) => {
      if (guideIds.has(item.id)) {
        context.addIssue({
          code: "custom",
          path: ["guides", "items", index, "id"],
          message: "规格图编号重复，请重新读取后重试",
        });
      }
      guideIds.add(item.id);

      if (content.guides.enabled && content.guides.source === "custom" && item.enabled) {
        if (!item.image) {
          context.addIssue({
            code: "custom",
            path: ["guides", "items", index, "image"],
            message: "请上传图片或填写 Shopify CDN 图片地址",
          });
        }
        if (!item.alt) {
          context.addIssue({
            code: "custom",
            path: ["guides", "items", index, "alt"],
            message: "请填写图片说明（Alt）",
          });
        }
      }
    });

    const specIds = new Set<string>();
    if (content.specs.display !== "hidden" && !content.specs.heading) {
      context.addIssue({
        code: "custom",
        path: ["specs", "heading"],
        message: "开启规格段落时请填写标题",
      });
    }
    content.specs.items.forEach((item, index) => {
      if (specIds.has(item.id)) {
        context.addIssue({
          code: "custom",
          path: ["specs", "items", index, "id"],
          message: "规格条目编号重复，请重新读取后重试",
        });
      }
      specIds.add(item.id);

      const hasLinkLabel = item.linkLabel.length > 0;
      const hasLinkHref = item.linkHref.length > 0;
      if (hasLinkLabel !== hasLinkHref) {
        context.addIssue({
          code: "custom",
          path: ["specs", "items", index, hasLinkLabel ? "linkHref" : "linkLabel"],
          message: "附加链接文字和链接地址需同时填写或同时留空",
        });
      }

      if (content.specs.display !== "hidden" && item.enabled) {
        if (!item.label) {
          context.addIssue({
            code: "custom",
            path: ["specs", "items", index, "label"],
            message: "开启条目时请填写名称",
          });
        }
        if (!item.body) {
          context.addIssue({
            code: "custom",
            path: ["specs", "items", index, "body"],
            message: "开启条目时请填写说明正文",
          });
        }
      }
    });
  });

const legacyShippingCopy =
  "Worldwide shipping $15 USD per order ($20 USD for US orders of 3+ OFFYs). In-stock orders process within 72 hours (Mon–Sat, excluding public holidays).";
const defaultShippingCopy =
  "Shipping starts at $15 USD. US rates depend on order value. Estimated US delivery is 10–20 business days after dispatch. Check your final rate at checkout.";

export const productDetailContentVersionSchema = z
  .strictObject({
    revision: z.number().int().nonnegative(),
    content: productDetailContentSchema,
  })
  .transform((version) => {
    // Parsing produces a fresh object. Only migrate the old, unedited default at read time.
    for (const item of version.content.specs.items) {
      if (item.id === "shipping" && item.body === legacyShippingCopy)
        item.body = defaultShippingCopy;
    }
    return version;
  });

export type ProductDetailGuideItem = z.infer<typeof guideItemSchema>;
export type ProductDetailSpecItem = z.infer<typeof specItemSchema>;
export type ProductDetailContent = z.infer<typeof productDetailContentSchema>;
export type ProductDetailContentVersion = z.infer<typeof productDetailContentVersionSchema>;

export function defaultProductDetailContent(): ProductDetailContent {
  return {
    guides: {
      enabled: true,
      source: "shopify",
      items: [
        {
          id: "size-guide",
          image: "",
          alt: "OFFY measurements: height 18 cm, body width 7.5 cm, head circumference 24 cm, arms and legs 3.5 cm. Allow ±0.5 cm variation.",
          width: 1080,
          height: 1350,
          enabled: true,
        },
        {
          id: "materials-guide",
          image: "",
          alt: "OFFY materials and craft: polyester body, hair and fiber filling with precision embroidery. Hand wash and dry flat. Do not bleach, iron or dry clean.",
          width: 1080,
          height: 1350,
          enabled: true,
        },
      ],
    },
    specs: {
      display: "collapsed",
      heading: "Details, sizing & shipping",
      items: [
        {
          id: "dimensions",
          label: "Dimensions",
          body: "Undressed doll: height 18 cm (7.1 in), body width 7.5 cm, head circumference 24 cm, arms and legs 3.5 cm (allow ±0.5 cm variation). Handcrafted finished dolls carry a normal ±1–2 cm tolerance.",
          linkLabel: "",
          linkHref: "",
          enabled: true,
        },
        {
          id: "materials",
          label: "Materials & care",
          body: "Polyester body, hair, and fiber filling with precision embroidery. Hand wash and dry flat. Do not bleach, iron, or dry clean.",
          linkLabel: "",
          linkHref: "",
          enabled: true,
        },
        {
          id: "shipping",
          label: "Shipping",
          body: defaultShippingCopy,
          linkLabel: "Shipping & FAQs",
          linkHref: "/faq",
          enabled: true,
        },
        {
          id: "returns",
          label: "Quality assurance",
          body: "Free replacement for verified manufacturing defects or substantial transit damage within 14 calendar days of delivery.",
          linkLabel: "Returns policy",
          linkHref: "/policies/returns",
          enabled: true,
        },
      ],
    },
  };
}
