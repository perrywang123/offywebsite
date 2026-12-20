# A1 · Google Merchant Center 商品 Feed（P0，美国首发）

## Why

按 IP 和市场 Cookie 定价会使普通直链的抓取报价不稳定。现有列表只有首图、空描述，也没有条码。

## What Changes

- 提供只读 RSS 2.0 接口。复用实时目录和详情页转换逻辑，按市场批量补齐正文、图片、SEO、系列和条码。避免逐款请求。整批验证通过才输出，价格和库存不缓存。
- 方案 1。九市场均支持带 country 的商品链接，先验收美国。新西兰实测 AUD，按 Shopify 原币种输出，单独核对后再提交。市场冲突时先确认切换再重算，拒绝则返回原市场。在 robots 的 /api/ 限制中仅放行这条 XML 及其查询参数。
- 已发售的补货采用 backorder，真正新品可预订才用 preorder，界面和结构化数据同步。预计发货日缺失、过期或超过一年则排除单品并报告。保留 Pre-order 徽标，详情页补充补货语义。
- 品牌方确认公仔、单卖包均无销售条码及正式型号，不把一般 SKU 当作 MPN。美国阶梯运费已按 Shopify 的四档金额在 GMC 账户配置，避免商品级固定费覆盖。保留其他市场原有配送配置，移除美国报价中不适用的固定邮费。公仔使用 Google 类目 1259，正价包 3032。

## Capabilities

- 新增 google-merchant-feed，扩展 market-localization 和 search-visibility。

## Impact

涉及主站商品、市场上下文和只读查询。保留购物袋和结账保护。无 Shopify 写入，仅向 GMC 提交美国免费商品源。

## 美国首发验收

- 生产地址为 `https://isoffy.com/api/feeds/google-merchant.xml?country=US`。仅开通英语 Free listings。由 Google 定时请求，每次直接查询 Shopify。上游不可用、市场异常、分页不完整、无可提交商品时返回 503，避免空文件覆盖正常商品。
- 美国运费按订单金额由 GMC 账户管理。以后 Shopify 修改运费时需同步核对 GMC。单品不固定写入 15 美元运费。
- 目前 Coming Soon 商品不接受预订，排除在商品源之外。已发售且可接受补货订单的商品用 [backorder](https://support.google.com/merchants/answer/6324448?hl=en) 和预计发货日。缺日期或日期不合规时在服务日志记录 `ship_date` 并忽略该商品。
- 品牌确认当前公仔和单卖手提包未获分配 GTIN 或 MPN，按 [Google 标识规范](https://support.google.com/merchants/answer/6324478?hl=en) 申报。未来如有条码或正式型号，须维护 Shopify 变体条码或商品 `custom.mpn`，并确保对 Storefront 可读。
- 验收时独立核对美国 Shopify 首变体 ID、价格和库存，并访问每个链接，验证可见价格、发货日、图片、结构化数据和无参数 canonical。测试切换原配送地和报价市场时不创建结账会话。
