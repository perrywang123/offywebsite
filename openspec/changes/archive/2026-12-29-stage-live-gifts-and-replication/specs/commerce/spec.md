## ADDED Requirements

### Requirement: Production gift checks independent of the editor

An opted-in storefront SHALL retrieve gift conditions from a fixed private reader, using an independent signing key, live Shopify discount queries and no editor fallback. The reader SHALL reject arbitrary queries, unsigned requests and other routes. It SHALL have no editing routes, worker capability or database mount.

#### Scenario: Editor unavailable

- **WHEN** a shopper reaches a live tote or SWAN QUEEN threshold while the editor is offline
- **THEN** the storefront can check the current rules without contacting the editor and preserves the existing per-order and variant constraints

#### Scenario: Invalid rule transport

- **WHEN** only the editor key is available or the independent reader cannot authenticate or fetch the current rules
- **THEN** no unchecked gift is allowed and ordinary purchases without gifts remain possible
