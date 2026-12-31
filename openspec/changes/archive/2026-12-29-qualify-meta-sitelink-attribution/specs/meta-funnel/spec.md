## ADDED Requirements

### Requirement: Paid checkout attribution with explicit SiteLink evidence

OFFY SHALL preserve the raw source and classify only an exact case-insensitive facebook-SiteLink value as Facebook SiteLink. A paid order match SHALL require a verified checkout, an allowed Meta source, paid or paid_social medium, one coherent numeric ad number from ad_id or utm_content and a click marker on the same checkout observation, plus membership in the selected ad report. Conflicting evidence MUST prevent a match.

#### Scenario: Valid historical SiteLink observation

- **WHEN** an eligible order has a verified checkout with facebook-SiteLink, a paid medium, matching IDs and a retained click flag but no click date
- **THEN** the matching report line receives one order association with a separate SiteLink classification and no confirmed seven-day click

#### Scenario: Partial, mixed or conflicting signals

- **WHEN** a lookalike source, missing required evidence, ambiguous click, conflicting ad IDs or unverified checkout would otherwise match an ad
- **THEN** OFFY does not credit the order, combine markers across observations, substitute a Shopify visit, or infer an ad from a campaign, name or amount

#### Scenario: New arrival cannot borrow a previous click

- **WHEN** a new unmarked paid label, repeated tracking parameter or incompatible marker arrives after an earlier paid visit
- **THEN** OFFY does not associate the new labels using a stale marker and does not interrupt checkout

### Requirement: Reviewable paid evidence diagnostics

The authorized comparison SHALL separately count SiteLink observations and missing or unusable tracking parameters by distinct verified order and support inspecting affected rows without exposing raw landing links, click markers or customer details.

#### Scenario: Evidence is partial or repeated

- **WHEN** linked checkout observations have missing source, medium, ad number or click evidence, or include SiteLink
- **THEN** each applicable category counts the order only once, independent of its match result, and orders with no Meta signals do not inflate missing parameter counts
