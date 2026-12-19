## Why
OFFY needs to change its series navigation without changing Shopify products, links or product priority. Only the four registered collections were routable.
## What Changes
- Add 09 系列管理 in the existing authenticated admin, with draft ordering, visibility, discovery, mobile/desktop preview, confirmation and rollback.
- Resolve stable collection IDs against current Shopify data and share the published visible order across storefront surfaces. Keep hidden series directly accessible.
## Capabilities
### New Capabilities
- series-navigation: Site-wide presentation settings for Shopify collections.
## Impact
SQLite migration 0019, admin workspace and API, Shopify Storefront reads, catalog routing, navigation and metadata. No Shopify writes or checkout changes.
