## 1. Bounded builder

- [x] 1.1 Reproduce undersizing in tests and cover small hosts, explicit limits and low headroom.
- [x] 1.2 Update defaults, preserve isolation and verify prebuilt and check-only paths.

## 2. Bag catalog

- [x] 2.1 Reproduce transient failures and test exhaustion, no retry cases, concurrent markets and log privacy.
- [x] 2.2 Implement a request-scoped retry for eligible reads only. Verify fail-closed responses and no checkout or feed retry.
- [x] 2.3 Run regression gates and local checks. No production release.
