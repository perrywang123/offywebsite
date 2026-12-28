# Offy 广告投放与看数：详细版

更新于 2026-11-20。每日操作见[简练版](meta-ads-sop.md)。以往的可靠性验证见[验收记录](meta-reliability-validation.md)。

## 谁负责上报

| 环节                      | 上报责任                         | Offy 后台能确认什么                                   |
| ------------------------- | -------------------------------- | ----------------------------------------------------- |
| 页面/商品浏览             | Offy Pixel                       | 许可内本地观察、是否调用 Pixel；实际接收看 Meta       |
| 成功加购                  | Offy Pixel + CAPI，共用 event ID | CAPI 接收回执、来源、金额与目录 ID                    |
| 成功生成 Shopify 结账链接 | Offy 本地 CheckoutReady          | Shopify 购物车结果、国家、结账诊断编号；不发 Meta IC  |
| 托管结账/成交             | Shopify 官方 Meta 集成           | 只读 Shopify 订单事实；实际 IC/Purchase 与去重看 Meta |
| 广告归因、花费、ROAS      | Meta Ads Manager                 | 不由 Offy 或来源标签重算                              |

Offy 展示最后一次记录的有效来源标签。新标签整体更新，空值或未替换的模板沿用之前的标签。真实 Meta 点击的 fbc 独立更新，保留原始捕获时间，观察上限 30 天。广告 ID 优先使用明确填写的字段。对 `meta`、`facebook`、`instagram`、`fb`、`ig` 的 `paid_social` 或 `paid` 流量，后台可以从纯数字的 `utm_campaign`、`utm_content`、`utm_term` 识别缺失的系列、广告、广告组 ID。查询保留的历史记录时使用同一规则。许可拒绝或 GPC 时跳过营销观察。撤回许可后删除已保留的 Offy 营销及关联订单证据。

内部访问带 `utm_source=offy_validation` 或 `utm_medium=internal_test` 时，新版本不初始化或发送 Pixel，不保存 CAPI 匹配载荷；Offy 仅保留许可内本地观察，后续无标签导航保留内测标记。已加载 Pixel 时先撤销本页发送许可。后台默认排除这些记录，旧待发送任务会被抑制；历史已发送事件保留事实，不能撤回 Meta。不要在测试窗口再打开带正式来源的落地页，否则会按新来源更新。

浏览器到 Offy 的观察请求遇到网络错误、4秒超时、429或5xx时，最多尝试3次，共用原事件 ID、发生时间和请求体，Pixel 不重复发送。同页最多50个待处理任务、同时2个请求、最长保留60秒；仅使用内存，关闭页面可能丢失。撤回、禁用或浏览器身份过期时取消待发任务，不补发未获许可的行为。此机制不阻塞加购或结账。

## 投放设置与广告 ID

广告账户 `1301113714798915`，数据集 `1120625754196383`。广告目标 Sales、转化位置 Website、优化事件 Purchase；Instagram 主页访问不能当成网站购买。网站 URL 使用真实 Offy 页面。下列内容放入 Meta 广告的 URL parameters 栏：

```text
utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}
```

Offy 后台的折叠链接助手能复制这段参数并预览拼接结果。它不会创建、编辑或发布广告。Meta 在真实投放时替换动态参数；手动打开带花括号的 URL 不会得到真实广告 ID。不要编造 fbclid；utm_source、ad_id 也不能取代平台广告互动证据。预览后由投放负责人单独确认预算、地区、日期、素材、目标及最终发布；不提交账号内其他草稿。

## 看效果和排障

**Ads Manager**：选好日期、账户时区和归因窗口，增加 Amount spent、Website purchases、Cost per purchase、Website purchases conversion value、Website purchase ROAS，结合 Link clicks、Landing page views、CTR、CPC。CPA=花费/归因购买数；ROAS=归因购买金额/花费。例：同币种花费100、归因购买金额300，ROAS=3，不等于净利润。Shopify全店成交包含其他来源，和 Meta 不必逐笔相等。

**Events Manager**：看 Overview、Diagnostics、事件的 Browser/Server 去重与匹配质量。总览处理前事件数不是订单数。一次 AddToCart 的 event ID 应一致；单有同名事件或“Meeting best practices”不能证明两套不同编号的结账已去重。本次停止 Offy 自发 IC，只影响上线后的新代码；旧页面未重新加载时仍可能调用旧 Pixel，历史数据保留。

看到 `Purchase` 去重警告时，先找一笔正常成交、两端都有记录的订单，在同一数据集比对事件名称和浏览器 `eventID`、服务器 `event_id`，再看平台去重结果。订单号便于找到同一笔成交。事件 ID 覆盖率 100% 也可能对应不同的 ID。若平台没有成对样本，记录为“待核实”，不要自行补发购买事件或按固定比例折算订单数。参见 [Meta 去重规则](https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events)。

**Offy 广告诊断**默认显示最近 7 个上海日历日，排除明确标记的内部测试及 Shopify 测试订单。选择日期、来源、campaign_id 或 ad_id 后点击「应用筛选」更新图表。事件类型、发送状态及漏斗阶段只筛选下方明细。读取失败时保留上次快照并提示。

明细最多保留滚动 30 天、全站 120,000 条。达到容量上限时，先归档较早且没有结账关联的普通浏览记录，保留有效期内的结账关联、订单证据和投递任务。没有可清理的浏览时放弃本次数据采集，购物仍可继续。如果后台提示明细可能不完整，先看保留起点和被清理的浏览数。缺记录的日子不能按零流量计算，提示也无法识别每一次未获许可或被浏览器拦截的访问。

「全站匿名日汇总」按上海日期最多保留 365 天，只列出明细已过期的日期。数据仅包含页面浏览、商品浏览、加购和结账准备的非内部测试事件次数。它不记录访客、来源、订单号或金额，不跟随广告筛选，也不计入广告漏斗。旧记录已经删除的部分无法补回。

排查 Shopify 落地丢失时，先确认营销链接保留参数，再核对同意状态和 Shopify 自己的浏览事件。主布局发布 `page_viewed`，普通商品详情与系列详情还会按真实 Shopify 数据发布 `product_viewed`、`collection_viewed`。只检查 `/__shopify/api/collect` 的返回码无法确认 Shopify 已接收浏览数据。参见 [Shopify 浏览事件与许可](https://shopify.dev/docs/storefronts/hydrogen/analytics)。

上方四个行为数字为各阶段独立去重的浏览器数，旁列保留事件次数，按完整匹配范围聚合，和每页30条明细无关。每日趋势可切换访问、商品浏览、加购、结账准备，并在浏览器数/事件次数间切换；点击/聚焦日期点或展开「查看每日数值」读取具体值。每日去重不能相加为周期去重。

漏斗按同一浏览器在窗口内的事件先后顺序串联 PageView → ViewContent → 带编号的 CheckoutReady → 该编号对应的 Shopify 付款历史订单，订单创建时间也必须在所选窗口内、且不早于结账准备。各阶段浏览器仅计一次；Buy Now 可跳过加购，加购显示为辅助分支。前序观察缺失时不补造，因此漏斗可能小于上方独立阶段数字。付款历史排除取消订单，默认排除测试，包含 PAID/PARTIALLY_REFUNDED/REFUNDED；后续退款在订单证据另列，不能称为净成交。订单未配置、首次同步未完成、失败、分页未完成或成功同步距今超过45分钟时，漏斗付款显示“—”，旧订单证据仍可查看。

首屏顺序例外：仅容忍同路径 ViewContent 比首个 PageView 提前最多2秒的组件初始化顺序偏差；跨路径、超过2秒或缺失 PageView 都不放宽，结账及订单时间约束保留。

点击漏斗阶段查看该浏览器队列的保留事件，点击广告行「查看链路」切换全局广告范围；同一浏览器可出现在多个来源组，不能跨组相加去重。未记录广告ID不能直接当作自然流量。事件的「查看链路」打开证据弹层，最多显示当前日期范围内同浏览器最近50条许可内事件、对应结账及订单事实。没有记录可能是未许可、拦截、撤回、保留期/容量或未带参数，不等于没有流量。

「采集与同步状态」的 CAPI 接收比例只统计 Offy 应发送的 AddToCart 任务，不把浏览器观察和 Shopify 官方事件算成发送失败；没有任务不显示100%。该比例与最终转化无关；花费、展示、点击、CPA、ROAS 和广告归因购买仍需查看 Meta 报表。

### 按 Shopify 订单查广告

打开 Offy 广告诊断，点击「查订单来源」，输入近 30 天的 Shopify 订单号。Offy 优先展示签名结账记录及其广告 ID。缺少 Offy 结账或广告 ID 时，后台会通过 Shopify Admin API 读取该单的销售渠道及访问记录。Shop 渠道订单能展示 Shopify 保存的广告 ID、来源与访问时间。只有点击标记、访问记录未就绪、存在多个广告 ID 或缺少证据时，页面会显示对应状态。后台按单读取，Shopify 访问记录不会写入 Offy 漏斗或订单列表。

复制有证据的广告 ID，在 Meta Ads Manager 的「广告」层查看对应素材及汇总转化。Shopify 或 Offy 显示的广告 ID 代表实际记录到的来源参数。Shop Campaigns 活动使用 Shopify 销售渠道 → Shop → Advertising 查看活动级归因。 [Shopify 订单转化详情](https://help.shopify.com/en/manual/fulfillment/managing-orders/analytics/conversion-summary) · [Shop Campaigns 订单报告](https://help.shopify.com/en/manual/online-sales-channels/shop/shop-campaigns/manage)

清除单号后，列表沿用顶部筛选，可分别按结账日期或付款日期查询，均为北京时间。付款时间取 Shopify 已付款订单最近一笔成功的 SALE 或 CAPTURE。缺少交易时间的订单仍可用结账日期或单号查找。每页展示 25 笔，金额汇总覆盖当前列表范围，按原币种分组。订单总额包含运费和税费，退款单列。

Shopify 只读扫描由管理后台的 KOL worker 执行，复用 Admin API 认证。首次同步和付款时间功能升级后各扫描最近 30 天内的相关订单。每次最多读 25 笔，至少间隔 10 秒翻页，完成后每 15 分钟检查，失败后隔 5 分钟重试。仅保存带 Offy 签名结账编号且仍有许可记录的订单。退款或取消会更新既有记录。

令牌缺失/权限不足时订单证据不可用，浏览、加购和结账继续。后台“CAPI 已接收”只说明 Meta 接受请求，不保证匹配广告。CAPI 永久错误停止，网络/429/5xx最多5次有限退避。未映射的商品仍可发金额事件，但不能宣称动态商品匹配完成。

## 受控验收

先在隔离环境运行 `OFFY_TEST_META=true pnpm exec tsx scripts/kol-integration.ts`，它使用独立端口和临时DB、模拟 Shopify/Pixel/CAPI。可用 `__test_consent=allow`/`deny` 测试许可，生产不使用这些参数。模拟订单不能证明真实付款、Meta归因或平台最终去重。

线上无付款检查使用内部测试标签：`utm_source=offy_validation&utm_medium=internal_test`，浏览→加购→打开托管结账，检查国家、商品、币种及后台证据后恢复购物袋，不输入支付资料。不要给线上全站临时启用 CAPI 测试码而污染真实事件。最后由投放负责人使用已发布的网站购买广告与获授权成交，核对具体订单、金额币种、Meta Purchase及广告归因；平台处理可能延迟，不反复刷新或付款。

## 二、服务器首次配置和分步发布

先确认代码已推送并拉取。所有命令在服务器 `/root/offywebsite` 执行，不需要输入服务器 IP。长任务建议在 tmux 中运行；本次不要求一起编译两个服务。

```bash
cd /root/offywebsite
git pull --ff-only
python3 deploy/configure-meta.py --env-file .env
```

脚本通过隐藏输入读取 **Meta CAPI access token**，不会显示在终端或写入 Git；它不是 Shopify Storefront/Admin 的令牌。令牌由管理员在 Meta 数据集的 Conversions API 设置中按当前页面权限生成/配置，相关新增授权应由资产管理员确认。不需要改 Shopify 线上支付密钥。暂时不提供令牌时按回车，只启用 Pixel，CAPI 关闭；已有令牌不会因回车被删除。脚本保留其他 .env 配置，并创建仅服务器可读的私密备份；不会自行部署或发布广告。

生产还需要原有 SHOPIFY_ANALYTICS_SHOP_ID、SHOPIFY_STORE_DOMAIN 等隐私运行时配置。缺少隐私许可接口时追踪保持关闭，不跳过许可。META_TRACKING_ENABLED、META_CAPI_ENABLED 默认 false。Meta 令牌注入一次后保留在私密 .env；后续拉 Git 不需要重复输入，除非过期/撤销/轮换。

生产服务器资源有限，优先使用构建机产出的预构建镜像，完成架构、Git revision 和校验和核对；具体见 [预构建发布](deployment.md#预构建镜像)。逐个发布，前一项完成并健康后再执行下一项：

```bash
bash deploy/update-storefront.sh --kol --prebuilt
bash deploy/update-admin.sh --prebuilt
python3 deploy/meta-worker.py check
python3 deploy/meta-worker.py start
python3 deploy/meta-worker.py status
```

前两条沿用现有独立 Git/Docker 更新脚本，`--prebuilt` 不在服务器编译；所需镜像必须事先加载并与拉取的源码 revision 一致，否则会拒绝发布。明确在服务器编译时才去掉该参数，构建资源检查仍适用。新 worker 启动命令只复用当前健康主站的已构建镜像，不编译、不重启 app/admin、不修改 Nginx。worker 0.25 CPU、96 MiB，每10秒处理一次小批量；内部认证自动读取正在运行的主站配置，不要求手工复制私密文件。当前 KOL 环境可以复用既有私密 KOL_WORKER_SECRET；没有 KOL 的新环境需单独配置至少32字符的 META_WORKER_SECRET。

每次以后更新主站后，再执行一次 `python3 deploy/meta-worker.py start`，确保 worker 使用本次 app 镜像。只更新后台时无需重启主站或 worker。模板已禁止公网直接调用 worker；真实 Nginx 不会由本次代码修改自动重载。即使尚未应用模板，worker 接口仍校验内部凭据。

## 三、目录 ID 配置

2026-11-09 只读核对：现有目录 `1430885911973275` 已有41个商品，并关联正确数据集。DOTTY DARLING 的实际单件 Content ID 为 `53547250549025`，父组 ID 为 `10557524934945`；Offy 页面为 `/products/black-pearl`。目录默认价格为 SGD55.90，Product Link 指向 `ujc6x6-41.myshopify.com/products/black-pearl`；Shopify 设置显示新加坡市场。目标为 Offy 网站及其他国家时，还需核对目录市场/币种和最终落地地址，不能只补商品 ID。是否存在其他国家的价格覆盖尚未核验，不将默认 SGD 价格直接判为所有国家配置错误。同步来源为 Shopify，应先设计可持续的链接/市场同步方案，避免 Meta 手改后被同步覆盖。

上述首次只读检查时，Offy 的映射为0项，目录 Events 显示0%匹配，Products → Actions 的1项提示为商品未匹配广告事件；这与 Events Manager 是否收到普通事件是两项检查。后续已逐项比对美国、英国、新加坡和香港的 Shopify 实时变体，现有 Meta 目录的41个 Content ID 均能唯一对应，已保存于 `config/meta-catalog-ids.json`。这份文件仅保存标识映射，不包含价格、库存或新的商品发布。

在生产 Git 更新后，用以下命令先检查、再仅写入映射。命令不会创建目录/商品、同步市场、发布广告或重启服务；执行前应核对目录仍为 `1430885911973275`，商品关系未变。写入时只更改 `META_CATALOG_IDS`，其他配置保留，原文件备份为600权限的本地文件。

```bash
python3 deploy/configure-meta-catalog.py --check
python3 deploy/configure-meta-catalog.py
```

运行中的应用需要重新读取环境变量才能生效。仅配置变化且应用代码没有变化时，维护人员应先记录/备份运行镜像和数据库，保留运行中的 KOL 开关及服务器自动准备的内部认证值，检查解析后的环境与现有容器相比只有 `META_CATALOG_IDS` 改变，再逐个重载同一镜像。不要直接执行缺少运行期认证准备的裸 Compose 命令，不要重打旧镜像 revision 冒充新代码，也不要执行整套构建。新应用代码发布仍遵循前述 revision 校验的独立发布流程。

**投放边界：**美国为优先市场。COLD KITTEN（`cold-kitten`）与 LEMON FIZZ（`lemon-fizz`）在美国 Storefront 可见，但不在当前 Meta 目录；它们未加入映射、未新发布到 Meta。未经所有者另行确认，不新增目录、添加商品或更改商品销售范围。Meta默认地区已改为美国、语言保持英语；现有商品源已保存并应用 `link` 域名替换规则，Meta提示等待下一次完整同步，实际商品字段仍需复查。基础新加坡价格和四国地区覆盖尚未完成验收，不能把映射上线等同于四国动态商品广告全部就绪。投放普通图片/视频广告时可直接使用对应的 `https://isoffy.com/products/...` 作为网站落地页，商品价格和可售范围仍由 Shopify 决定。详细边界及证据见 [现有目录上线验收](meta-catalog-activation-validation.md)。

事件金额来自实时 Shopify 当前市场数据。目录 ID 不根据商品名、SKU 或内部 code 猜测。需要在 Meta Commerce Manager 对照商品的实际 retailer/content ID，配置 `META_CATALOG_IDS` 为“Offy 当前商品 code → 该商品实际 Meta 目录 ID”的 JSON。示例结构：

```dotenv
# 仅说明格式，不能把下面示例 ID 当成真实映射发布。
META_CATALOG_IDS='{"商品实际code":"Meta目录实际retailer-id"}'
```

未配置映射时，浏览、加购事件仍可发送金额/币种/件数，但不编造 content_ids。后台会提示未提供目录 ID；动态商品广告及商品级匹配必须完成这项核对。修改后分别发布主站/后台以读取新运行配置。不要因后台“已按配置映射”就跳过 Meta 目录里的实际匹配核验。

## 运维和关闭

两个服务更新仍独立。上线本版前暂停旧 Meta worker，发布主站/后台后用 `python3 deploy/meta-worker.py start` 复用新主站镜像。后台更新会重启 KOL worker，使只读订单扫描生效。无论代码或配置变化，不在2核生产服务器并发编译。新增表是可加迁移，不修改订单和支付配置。

紧急关闭时，关闭 META_TRACKING_ENABLED 和 META_CAPI_ENABLED，独立更新主站读取配置，再停止 Meta worker。无需修改支付密钥。事件接收和队列消费驱动过期清理。全部停用时需要保留清理任务或由管理员处理保留期。真实凭据始终只存服务器 .env，不进入 Git、文档或截图。

依据：[Shopify Meta 数据共享](https://help.shopify.com/en/manual/promoting-marketing/analyze-marketing/meta-data-sharing)、[Customer Privacy API](https://shopify.dev/docs/api/customer-privacy)、[Admin Order 字段](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/Order)。
