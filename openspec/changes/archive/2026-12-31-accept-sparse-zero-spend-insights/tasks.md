## 1. Sparse reporting

- [x] 1.1 Validate the change and reproduce the zero-spend failure with red tests.
- [x] 1.2 Accept bounded missing impressions, preserve purchase windows, and reject malformed or incomplete responses.
- [x] 1.3 Distinguish missing rows, partial known counts and explicit zero in the admin panel.

## 2. Verification

- [x] 2.1 Check both inactive and active reporting periods, verified checkouts, receipt evidence and Purchase deduplication with read-only sources.
- [x] 2.2 Verify the local browser, regression suite, types, lint, formatting, build and strict specs without publishing.

The signed-in admin view supplied checkout and receipt evidence separately from the local Meta and Shopify clients. The independent local OFFY session was offline. Meta provided aggregate Purchase diagnostics but no usable paired purchase samples. No per-order deduplication claim follows from these checks.
