## 1. Contracts

- [x] 1.1 Validate strictly. Reproduce the retired origin and missing paid review with failing tests.

## 2. Read-only comparison

- [x] 2.1 Require a fresh connection at the current management origin in the local review utility. Verify failed sessions, bounded reads and redaction.
- [x] 2.2 Add spend-based review and filtering in the existing link panel. Keep unverified coverage and historical attribution separate.
- [x] 2.3 Separate an explicit Meta API block from an invalid read grant and a network failure.

## 3. Verification

- [x] 3.1 Check real sources, the two example orders, local admin UI, date changes and authentication. Document any access gaps separately.
- [x] 3.2 Run regression gates, update operator notes and archive.

## Acceptance record

The local comparison read live Shopify orders. An authenticated browser separately confirmed the two example orders and the payment-date list at the current admin origin. The local bridge was tested with simulated credentials, including the expired-session path. Historical data was deliberately replayed separately. The isolated UI check used synthetic data at 320, 390, 768 and 1600 px. Type checking, all 1,591 tests, lint and a clean isolated production build passed.

Fresh simultaneous verification remains pending. The local order reader needs a new login after cutover, and Graph returned 200 / 5258005 during grant verification. The developer portal requires account-owner verification. The local report kept both gaps visible without substituting historical rows. No external settings or production releases were changed.
