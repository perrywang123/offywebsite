# 美国 GMC 商品标题对照

2026-12-28 本地验收。以 `386965a` 为基准，使用 Shopify 同一批只读数据分别生成改动前后的 Feed。5 款商品当时都为现货，覆盖 Princess、Dress-Up 和 Streetwear 三个系列。

| GMC 商品 ID（`g:id`） | 线上标题                                            | 本地试验标题                                                |
| --------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| `53547107516705`      | OFFY Mint Breeze Plush Bag Charm – Princess Series  | is.offy Mint Breeze Plush Bag Charm – OFFY Princess Series  |
| `53547209720097`      | OFFY Pink Mallow Plush Bag Charm – Princess Series  | is.offy Pink Mallow Plush Bag Charm – OFFY Princess Series  |
| `53547344232737`      | OFFY Petite Bunny Plush Bag Charm – Dress-Up Series | is.offy Petite Bunny Plush Bag Charm – OFFY Dress-Up Series |
| `53547349573921`      | OFFY Burger Doll Plush Bag Charm – Dress-Up Series  | is.offy Burger Doll Plush Bag Charm – OFFY Dress-Up Series  |
| `53582974452001`      | OFFY Slowday Plush Bag Charm – Streetwear Series    | is.offy Slowday Plush Bag Charm – OFFY Streetwear Series    |

Feed 按 Shopify 商品 ID 固定试验名单。表格中列出的是 Feed 使用的变体 ID，方便在 Merchant Center 按商品追踪。商品下架时不会由其他款自动替补。

## 本地验收

- 美国共 29 条，只有以上 5 条的 `g:title` 变化。其余 24 条、商品顺序及所有其他字段保持一致。本地默认请求与显式 `?country=US` 输出相同，和线上美国 Feed 对照也只有这 5 处差异。
- CA、GB、AU、NZ、SG、MY、TH、HK 各 27 条。各市场新旧 XML 逐字节一致。
- 5 个美国商品页均返回 HTTP 200。商品主标题、页面标题及 Product 结构化数据沿用原来的命名。浏览器实测 MINT BREEZE 仍显示原名、价格和购买按钮。

本次没有发布或修改 Shopify、Merchant Center。搜索曝光和点击效果需要在发布并被 Google 抓取后另行观察。
