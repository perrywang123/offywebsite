# product-priority Specification

## Purpose

Let OFFY operators prioritize selected products in the home roster and full catalog while preserving each market's live Shopify availability and the relative order of other items.

## Requirements

### Requirement: Shared priority on two catalog surfaces

The storefront SHALL move eligible products to the front in published order on the home All Products roster and /products only. It SHALL use stable Shopify product IDs and preserve original order for the remainder, without mutating shared results or changing membership of either surface.

#### Scenario: Market and availability change

- **WHEN** a promoted item is unavailable, on hold, upcoming, a gift, free, display-only, merchandise or missing from the market
- **THEN** skip its priority without a gap and retain its natural listing if present, restoring priority when eligible including purchasable pre-orders

#### Scenario: Unconfigured or unavailable

- **WHEN** no priority is set or local priority storage is unavailable
- **THEN** retain Shopify-derived order and preserve normal catalog failure handling without any substitute products

### Requirement: Operator control and preview

The authenticated admin SHALL allow searching, filtering, selecting, ranking by drag or number, pinning, removing, undoing, previewing two surfaces on mobile and desktop across markets and comparing the draft with the published and original order.

#### Scenario: Unpublished edits

- **WHEN** editing in a tab, simulating unavailability or restoring the previous publication into the editor
- **THEN** the storefront remains unchanged until explicit confirmation, and simulated state never enters publication

### Requirement: Atomic publication

The system SHALL require normal admin ingress, session, origin and CSRF controls, validate new selections against live Shopify, reject duplicate IDs and stale versions and atomically record the revision, current and previous ordered IDs and audit entry. It SHALL NOT write to Shopify.

#### Scenario: Two editors

- **WHEN** a newer revision exists
- **THEN** refuse the older publication with a conflict and allow reloading

#### Scenario: Restore or clear

- **WHEN** an operator publishes the previous order or an empty order
- **THEN** the next request to either storefront surface reflects that version without a deployment
