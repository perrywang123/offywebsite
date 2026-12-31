## ADDED Requirements

### Requirement: Bounded read-only comparison inputs

Every Shopify comparison page SHALL use the same quoted UTC start (inclusive) and end (exclusive) derived from the selected Shanghai dates. The CSV reader SHALL recognize the supported Chinese and English ad headers without guessing a website metric or weakening account and reporting time confirmation.

#### Scenario: Order spans the Shanghai day boundary

- **WHEN** the interval covers multiple pages
- **THEN** every page uses both quoted UTC timestamps, and a returned order outside the interval makes the Shopify comparison unavailable.

#### Scenario: Ads Manager exports Chinese columns

- **WHEN** the operator selects a Simplified Chinese ad-level export with 购物次数 and no website purchases column
- **THEN** preserve the ad identifiers and original currency, treat the metric as total purchases only, and leave the website purchase difference unset. Reject aliased duplicate columns, repeated ads and mixed accounts.
