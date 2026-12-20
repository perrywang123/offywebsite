# Track A release checks

Tests reproduced mismatched GBP and SGD fallbacks, a hyphenated hold, unconfirmed handle redirects, and market-inconsistent cart responses before the fixes. Both the route and payment provider ran against an isolated fake Shopify cart transport. No Shopify cart or order was created.

The local standalone build used an isolated SQLite database. With US detection and confirmed GB and SG preferences, the bag endpoint returned the live MINT BREEZE prices of GBP 33.90 and SGD 55.90. A deliberately stale US expectation still returned 409. Browser checks confirmed that switching a populated bag kept quantity one, updated the subtotal, preserved the campaign key, removed the one-off country parameter and restored both purchase controls. The local test item was removed.

| Market | Live offers | Restocks | MINT BREEZE |
| ------ | ----------: | -------: | ----------: |
| US     |          29 |        7 |   USD 45.90 |
| GB     |          27 |        6 |   GBP 33.90 |
| SG     |          27 |        6 |   SGD 55.90 |

These are observations at test time. Each XML price agreed with the live page and its Product offer. Canonical, Open Graph URL and x-default remained free of market and campaign parameters. Three invalid query cases returned HTTP 400 with no-store and noindex. Empty, incomplete or unverifiable results were exercised using isolated fixtures.

[Google availability rules](https://support.google.com/merchants/answer/6324448?hl=en) distinguish previously released replenishment orders from first releases. The live assortment supplied no orderable first releases. Explicit preorder status and its required date were exercised using fixtures. Account-level order-value shipping remains authoritative, without a flat per-item override. No product handle change is scheduled.
