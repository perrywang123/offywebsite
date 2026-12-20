## 1. Decisions

- [x] 1.1 Use final engineering scope, check the live handle and strictly validate.

## 2. TDD and acceptance

- [x] 2.1 Red tests for language links, first visible card, ordered JSON-LD, indexing, headings, hidden series, conditional alias safety and live old handles.
- [x] 2.2 Implement approved changes and refactor once green. Check no impact on gift claims, catalog membership or ranking.
- [x] 2.3 Run types, lint, full tests, build and browser checks on mobile and desktop. Compare the LCP candidate’s loading behavior and inspect rendered markup and sitemap.
- [x] 2.4 Archive, strictly validate and commit separately. Verify public URLs and markup if released.

## Local acceptance

- The first cover previously used lazy loading and a reveal wrapper. It now loads with high priority without that wrapper at 375px and 1440px. Later covers remain lazy. No field LCP improvement is claimed.
- All 51 local sitemap entries carried both alternate links. The four visible series links matched the ordered JSON-LD and both gift URLs were still indexable. The existing handle was live and the proposed handle returned no Shopify product.
