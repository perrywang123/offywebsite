## Why

运营需要在不同系列中独立调整主推款。当前所有系列沿用 Shopify 集合顺序，而全局优先级同时控制全部商品和首页圆图，不能表达某一系列独有的陈列顺序。

## What Changes

- 在系列管理里为每个已启用系列增加独立的商品排序、市场预览、模拟售罄和版本恢复。
- 按集合 ID 保存手动位置，按实时库存计算前台位置。详情页同系列推荐沿用相同排序。
- 保留 Shopify 原始商品流、全局优先级和所有购买规则。

## Capabilities

### Modified Capabilities

- series-navigation
- commerce

## Impact

后台沿用系列查询和管理权限。新增 SQLite 迁移、单系列发布操作和主站系列展示逻辑。Shopify 只读。
