# SEO：当前实现与后续工作

更新：2026-12-20。本轮已完成第三批 SERP 展现、结构化商业数据、索引洁净度与 TTFB/LCP 性能止血（见 `openspec/changes/archive/2026-12-20-serp-and-crawl-performance/`）；Merchant Center 仍按用户决定待后续开通。此前第一、二批验收记录见 [本轮验收](seo-search-visibility-validation.md)。

- **SERP 标题与摘要提纯**：普通公仔系列商品（不含周边/托特包/贴纸/赠品）在 Shopify 未填 `seo.title` 时自动附加 `Plush Bag Charm` 品类词，已填则优先沿用 Shopify；搜索元描述与 `Product` JSON-LD 自动剥离独立到货备注与服装固定说明，首句直接展示商品核心卖点。
- **Merchant Listing 结构化数据与图片搜索**：`Product` JSON-LD 对预购款输出标准 `PreOrder` + `availabilityStarts`；对正价商品输出已核验的全球 `$15 USD` 运费（`OfferShippingDetails`，现货附真实送达天数）与如实的退换货政策链接（`MerchantReturnNotPermitted` + `/policies/returns`）；补齐 `Organization` 法律主体/客服邮箱、`CollectionPage` + `ItemList`（`/products` 与 `/collections/[series]`）及赠品页 `BreadcrumbList`；拉取 Shopify `image.altText` 并提供品类描述回退 `alt`；普通公仔 PDP 新增可抓取原生 `<details>` 规格与配送说明。
- **索引洁净度与路由**：`/en` 及 `/en/*` 改为 `308` 永久重定向；`robots.txt` 屏蔽 `/r/`、`/discount/`、`/__shopify/`；`sitemap.xml` 聚合多市场（US/GB/SG/HK）去重、排除 `untitled-*` 草稿页（PDP 同步 `noindex, follow`）并输出真实 `updatedAt` `<lastmod>` 与 `<image:image>`；修正 `/bag-charm` H1 拼写空格并补充 `/products` 导流入口。
- **TTFB / LCP 性能止血（严格不回退本地商业快照）**：对非价格结构型元数据（区域可见性 handle 索引、国家列表、系列元数据）加入严格到期、失败闭环的短 TTL 并发合并缓存；收窄嵌套 `collections(first: 25)` 查询复杂度；`ProductGrid` 首屏前 4 张卡解除 `<Reveal>` 隐藏并为首 2 张加 `priority`；首页 1.8 MB `collab-ips.png` 改为 `next/image`。

首页、商品列表、三个系列、About、故事、FAQ 和新品预告现在使用经确认的搜索文案；各页有自己的 canonical、英文 alternate 和 OG 标题/摘要/URL。站内商品名称、价格、图片、市场和结账逻辑不随搜索文案更改。新搜索图标采用用户提供的完整黑白 OFFY Logo，等比生成 96×96 PNG，Header 横版 Logo 保持原样。

商品页和系列查询增加 Shopify `seo { title description }`。商品 metadata 分别优先采用非空 SEO 字段，空值使用当前 Shopify 商品名/描述；系列空值采用已确认的品牌系列文案。商品的 SEO 标题不会替换页面可见名称或 JSON-LD 商品事实，不对贴纸、赠品、包袋统一加“Plush Bag Charm”。2026-11-18 网络恢复后，已在 Shopify 商品编辑页保存 LITTLE HEIRESS、WILD SWEETIE 两个已确认示例的搜索标题与摘要；Storefront API 和 Offy 线上 HTML 均已读到，原正文、图片、价格、变体、可售状态及系列归属保持。没有扩大 Admin 应用权限，也没有为此重新部署应用。

可购买包挂搜索意图由现有 `/products` 承接：标题和简介明确品类，商品仍来自当前市场的完整 Shopify 清单；三个系列、成员、顺序、商品卡和购买按钮保持。`/bag-charm` 仍是 upcoming 新品预告，不当成已上架商品页面。

Product 增加稳定 URL/@id 和卖家实体关联，WebSite/Organization 增加名称别名和发布者关系。价格、币种、库存继续来自页面同一份实时商品；没有编造评分、GTIN、退货条件或运费。页脚版权/菜单所在 div 使用 `data-nosnippet`，正文仍可供搜索引擎理解。

## 基础设施与 Google

`www.isoffy.com` 先前证书仅覆盖裸域；本轮独立扩展证书并设置保留 path/query 的 301 到 `https://isoffy.com`。操作脚本 [ensure-www-redirect.sh](../deploy/ensure-www-redirect.sh) 仅修改专用 www vhost、签发/续签证书和 reload Nginx，不构建、重启应用或修改 Shopify 域名/DNS。先备份，预检失败恢复旧 www 配置；证书已签发后保留同时覆盖裸域与 www 的有效证书。

Search Console 采用用户明确授权的当前 Google 账号验证 `https://isoffy.com/`，公开验证标记进入 HTML head；本轮已完成所有权验证，sitemap 显示“成功”，发现 58 个网页；这不等于 58 页都已收录。首页已确认收录，并已成功请求重新抓取一次。Google 自行决定何时抓取，以及是否使用提交的图标、标题和摘要，不能承诺立即替换或提升排名。

Merchant Center 当前账号无可访问商家账户。用户选择稍后配置，本轮没有创建账户、feed、广告或商品。后续需核对真实商家国家、站点认领、美国价格/落地币种、配送/退货、赠品与区域商品资格；Headless 域名不能直接假设官方 Shopify 渠道会给出 isoffy.com 落地地址。先核对实际导出链接再选择官方同步或独立 feed。

## 仍需处理

- 其余商品的 SEO 文案由运营在 Shopify 逐步维护；已完成两个普通商品示例，不批量套用。
- SWAN QUEEN 等赠品的搜索展示：目前通用 Product/Offer 仍按 Shopify 当前可见价输出，不把占位价擅自改为零、不改购买条件。启用 Merchant Center 前应明确赠品排除/标记规则，经用户确认后处理。
- Merchant Center 免费商品展示按用户决定暂缓。
- Core Web Vitals、LCP 图片、长尾内容和外链属于后续性能/内容批次，本轮未给出测量分数或排名承诺。

## 持续护栏

Shopify 故障仍显示品牌化重试并 noindex，不能回退旧商品/旧价。商品 API 和 sitemap 上游失败继续 503 + no-store，明确缺失才 404；cart/checkout 不索引。测试与截图不能替代 Google 收录或 Merchant 审核证明。

官方依据：[favicon](https://developers.google.com/search/docs/appearance/favicon-in-search)、[Shopify SEO 字段](https://shopify.dev/docs/api/storefront/latest/objects/SEO)、[商品结构化数据](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing)、[摘要排除](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)、[Google & YouTube 渠道](https://help.shopify.com/en/manual/online-sales-channels/marketplaces/google/getting-setup/connect)。
