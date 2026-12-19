## 1. Spec & TDD tests

- [x] Author and validate OpenSpec change `2026-12-19-pdp-estimated-delivery`.
- [x] Add failing unit tests for `extractEstimatedDelivery` (metafield priority, standalone description extraction, `*Estimated` without space, deduplication, mixed/conflicting paragraph preservation).
- [x] Add failing tests for `fetchProductData` (`custom.estimated_delivery` metafield) and `getLiveProductByCode` pass-through.
- [x] Add failing PDP and `ProductGiftOffers` component tests for Plan A1 rendering, state mutual exclusion (`Pre-order`, `on hold`, `Sold out`, `Coming Soon`), and removal of the default gift note.

## 2. Implementation

- [x] Implement `src/lib/catalog/product-delivery.ts` and `src/server/shopify/product-delivery.ts`, and wire through `products.ts`, `types.ts`, and `live.ts`.
- [x] Add `ProductDeliveryNotice` (Plan A1) and integrate into `src/app/[locale]/products/[code]/page.tsx` with matched `messages/en.json` and `messages/zh.json` keys.
- [x] Remove the default `"All eligible gifts are automatically included."` fallback in `src/components/product/ProductGiftOffers.tsx`.
- [x] Update `DESIGN.md` to reflect Plan A1 and the gift footnote removal.

## 3. Verification & Archive

- [x] Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm build`.
- [x] Verify real live Shopify data on a local production build across mobile (375px/390px) and desktop (1280px/1440px) viewports (in-stock MINT BREEZE, single-attribute LEMON FIZZ, Pre-order NEON RUSH, Sold out SUNNY SIDE UP).
- [x] Archive OpenSpec change after verification passes.
