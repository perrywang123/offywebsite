import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/feeds/google-merchant.xml$", "/api/feeds/google-merchant.xml?"],
      // 英文站无前缀:`/checkout`、`/cart` 就是真实地址;
      // 同时屏蔽内部 KOL 跳转短链(`/r/`)、折扣跳转(`/discount/`)与内部代理路径(`/__shopify/`),
      // 避免浪费爬虫抓取预算。
      disallow: ["/api/", "/checkout", "/cart", "/r/", "/discount/", "/__shopify/"],
    },
    sitemap: `${env.SITE_URL}/sitemap.xml`,
  };
}
