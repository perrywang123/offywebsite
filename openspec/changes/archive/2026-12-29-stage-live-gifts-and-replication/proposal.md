## Why

The production bag and checkout still rely on the legacy admin for live discount rules. An online backup alone cannot follow new writes and the rehearsal journal depends on functions missing in older writers.

## What Changes

- Deploy a separate internal, authenticated live discount reader on the storefront host. Check it before moving storefront traffic. Keep customer, analytics and worker behavior unchanged.
- Add an opt-in, single-writer SQLite replication stage. Use a transactionally consistent source identity and change counter, encrypted verified checkpoints and differential catch-up. No customer request waits for replication.
- Keep production editing, DNS and jobs on their current owners during the stage. Prevent promotion of a stale or unverified copy.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- commerce: hosted checkout and bag gift checks can use a dedicated reader.
- deployment: production-compatible warm replica and release gates.

## Impact

Storefront, private reader, production Compose and deployment helpers, opt-in SQLite metadata, restricted peer service, tests and recovery instructions. No external order, Shopify, 4PX, analytics or DNS changes.
