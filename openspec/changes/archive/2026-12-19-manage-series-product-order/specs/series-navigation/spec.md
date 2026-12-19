## ADDED Requirements

### Requirement: Independent ordering inside a collection

The authenticated series editor SHALL provide per-collection full ranking with drag, keyboard, rank, pin, step, bottom, search, undo, draft, restore, phone and desktop comparison, market selection and simulated sell-out. The editor SHALL distinguish manual and displayed rank and compare with the unchanged global lists.

#### Scenario: Independent publication

- **WHEN** the operator confirms one collection's order
- **THEN** the server verifies the collection and newly selected product IDs using read-only Shopify queries and existing admin authentication, ingress, origin and CSRF controls
- **AND** only this collection's IDs, previous sequence, revision and audit record change atomically without publishing simulations, navigation or other drafts

#### Scenario: Conflict or invalid input

- **WHEN** a revision is stale, IDs are duplicated, unknown or outside the collection, validation fails or Shopify is unavailable
- **THEN** publication is refused and the operator can recover without replacing the current release

#### Scenario: Default, changing membership and inventory

- **WHEN** a series is rendered in a market
- **THEN** apply its saved sequence to current members only, append new members in Shopify order and retain saved slots for absent products during regional edits
- **AND** keep pre-orders and upcoming looks in place and stably group sold-out and held looks last until available, including when the sequence is empty
- **AND** do not change global priority, All Products, home circles, editorial selection, series visibility, other series, product facts or purchase behavior

#### Scenario: Restore

- **WHEN** the operator loads the previous version or clears the sequence
- **THEN** only the series draft changes until explicitly confirmed
