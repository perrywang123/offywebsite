## 1. Evidence lifecycle

- [x] 1.1 Write failing retention, reporting and withdrawal tests.
- [x] 1.2 Preserve checkout/outbox evidence, bound raw retention, roll up anonymous counts and surface affected dates.

## 2. Tracking and ownership

- [x] 2.1 Reproduce route and transport defects and test the Purchase boundary before implementation.
- [x] 2.2 Register and restrict the proxy, preserve Shopify's request context, and guard CAPI delivery.
- [x] 2.3 Verify and add route-specific Shopify views using existing live data and the consent-gated bus, without duplicating Meta deliveries.

## 3. Verification

- [x] 3.1 Check local SQLite, Next build routes, mock shopping and checkout in a browser, consent, retry and deduplication without live writes.
- [x] 3.2 Record the limits of the read-only Purchase audit, update operator notes, run full gates and archive.
