## ADDED Requirements

### Requirement: Asset integrity and measured optimization

Public asset cleanup SHALL require evidence of no remaining dependencies including published and saved homepage configurations. Optimized artwork SHALL preserve intended detail, layout and transparency.

#### Scenario: An image cannot be proven unused

- **WHEN** the reference audit is incomplete, a configuration references the file or external use remains unresolved
- **THEN** retain the original path and record the blocker

### Requirement: Refresh valid collection metadata without serving expired data

Only structural collection metadata SHALL opt into refresh ahead. Prices, inventory and purchasability SHALL never enter this cache. Background failures SHALL NOT extend the original deadline.

#### Scenario: A request arrives in the refresh window

- **WHEN** multiple requests hit a still-valid key near its deadline
- **THEN** serve the valid value immediately and start at most one refresh per key

#### Scenario: Expired key with a failed refresh

- **WHEN** a caller arrives at or after the deadline and the shared load fails
- **THEN** propagate failure without returning stale content and allow a later retry

#### Scenario: Eviction during refresh

- **WHEN** a background load finishes after a clear operation
- **THEN** its pre-clear result cannot repopulate the cleared key
