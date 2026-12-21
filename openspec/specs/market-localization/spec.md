# market-localization Specification

## Purpose

Define stable shipping destinations, browser recommendations, live Shopify choices and safe market changes without losing bag identities or mixing market facts.

## Requirements

### Requirement: Stable destination resolution

The storefront SHALL prefer a valid manual destination, then its unexpired automatic decision. Manual choices SHALL retain their existing 90-day cookie behavior, including legacy manual cookies. Automatic decisions SHALL carry a server-generated timestamp, have a fixed 30-minute lifetime and SHALL NOT be extended by reads or repeated resolve calls. Expired, malformed, future-dated and timestamp-free legacy automatic decisions SHALL be ignored. A fresh decision SHALL use a configured trusted country header or real-client IP, then a geographical IANA browser timezone, then a valid regional browser language, finally US. Bare languages, UTC offsets, unknown zones and malformed country codes SHALL NOT imply a country. Browser hints SHALL NOT override a usable IP result or saved manual choice. Except for an explicitly scoped read-only product offer, the chosen country SHALL be shared by catalog, bag and checkout and diagnostics SHALL retain bounded source evidence without raw IP.

#### Scenario: Browser fallback after unknown IP

- **WHEN** IP cannot resolve a country and the timezone is Europe/London while the language is en-US
- **THEN** GB is recommended; without a mapped timezone, en-GB yields GB; with no useful signals US is used

#### Scenario: Explicit choice and session stability

- **WHEN** a visitor has a manual US preference or an automatic GB recommendation less than 30 minutes old and their IP changes
- **THEN** the existing choice remains; only the automatic recommendation becomes eligible for fresh resolution at its original 30-minute boundary

#### Scenario: Expired or legacy automatic recommendation

- **WHEN** an automatic cookie is at least 30 minutes old or has no valid server timestamp
- **THEN** the server resolves a fresh recommendation using current signals; a corresponding legacy manual choice remains unchanged

### Requirement: Destination selection and bootstrap

The storefront SHALL expose the approved desktop panel, mobile bottom sheet and bag destination entry. Supported choices and displayed currencies SHALL come from Shopify. Confirmation SHALL precede manual persistence and repricing; cancel SHALL not change destination. Browser hint bootstrap SHALL be bounded, verify persistence before reloading, preserve the current URL and avoid reload loops when cookies or requests fail. An established destination context SHALL be checked on route/query changes and visibility return; expiry or a changed destination SHALL rehydrate the page consistently. Bag catalog reads SHALL carry their displayed country and reject a mismatch before Shopify reads, preserving identities while requesting consistent rehydration. Active pages SHALL NOT be reloaded by a periodic expiry timer and an open destination dialog SHALL NOT be interrupted. Failed market reads/saves SHALL offer retry and SHALL NOT claim a successful change. Same-origin mutation protection and country validation SHALL apply.

#### Scenario: Switching with a bag

- **WHEN** a visitor confirms another destination with saved items
- **THEN** the UI first explains repricing/availability review, preserves item identities and quantities, and opens the revalidated bag after switching

#### Scenario: Product not sold in the new destination

- **WHEN** a destination switch makes the current product URL unavailable
- **THEN** a branded not-found boundary preserves destination and bag controls without unverified commercial facts

#### Scenario: Cookies unavailable

- **WHEN** a browser cannot persist the destination cookie
- **THEN** bootstrap does not loop and a manual save does not falsely announce success

#### Scenario: Returning after automatic expiry

- **WHEN** a visitor returns to or navigates within an established automatic session after its preference expired
- **THEN** the current URL is reloaded once at that boundary for fresh resolution; ordinary idle time causes no forced reload

#### Scenario: Bag read after expiry

- **WHEN** a bag displayed in GB requests catalog facts after automatic expiry resolves SG
- **THEN** the list/detail read returns a destination conflict without querying Shopify, no SG facts are displayed in the stale GB context, and a same-URL reload preserves the bag for review

### Requirement: Safe country database refresh

A valid optional external Country database SHALL be usable independently of application rebuilds. Missing credentials or an absent/invalid external database SHALL NOT prevent storefront startup. Download credentials SHALL remain private and SHALL NOT enter client code, image layers, logs or Git. The updater SHALL preserve the last valid database on failure and SHALL NOT modify products, orders or payments. The companion SHALL check immediately on first start and every 72 hours thereafter, downloading only when necessary. Starting it SHALL NOT build or restart the storefront, management application or commerce workers.

#### Scenario: Refresh unavailable

- **WHEN** enrollment is incomplete or a refresh fails
- **THEN** the current valid lookup remains usable and timezone/language/US fallback continues to work

#### Scenario: Low-frequency isolated updates

- **WHEN** an operator starts the Country database companion with valid private credentials
- **THEN** only the updater service starts, an initial check runs immediately and subsequent checks occur every 72 hours without rebuilding or restarting commerce services

### Requirement: Stale destination checkout protection

Storefront checkout requests SHALL carry the country whose prices were displayed. If this differs from the current server destination, checkout SHALL return a recorded conflict before calling Shopify and prompt review. Older clients without the field MAY continue using the server country.

#### Scenario: Destination changed in another tab

- **WHEN** a stale US page submits checkout after the shared preference changes to GB
- **THEN** no Shopify cart is created, the failed attempt is recorded, and the shopper is asked to refresh and review

### Requirement: Read-only product market links

A supported product country query SHALL select one explicit offer for server rendering and hydration without persisting a new destination or silently repricing a saved bag. Ordinary links SHALL retain current localization.

#### Scenario: Market conflict

- **WHEN** a shopper with a different saved destination opens a GB product link
- **THEN** display the GB offer in GBP, require agreement before switching for purchase, and revalidate any bag on change
- **AND** preserve the checkout mismatch guard and offer the original market on cancellation

### Requirement: Verified purchase destination for merchant links

Product pages SHALL use the live Shopify offer in its returned currency independently of merchant feed currency requirements. Both checkout intents SHALL continue using the confirmed destination and enforce stale-destination protection before creating a cart.

#### Scenario: Mismatched offer

- **WHEN** Shopify returns a valid offer in another currency for a tagged product page
- **THEN** render the live price and currency in the page and structured offer without withholding the product or marking it unindexable due to this difference

#### Scenario: First-time visitor confirms the offer

- **WHEN** a shopper confirms a GB or SG offer despite a different detected region
- **THEN** the confirmed preference drives the catalog and Shopify buyer identity for bag and immediate checkout

#### Scenario: Conflicting checkout response

- **WHEN** the returned Shopify cart explicitly contradicts the confirmed US, GB or SG country or expected currency
- **THEN** record a best-effort market mismatch diagnostic with only expected and returned market codes
- **AND** continue all existing gift and purchase checks and return the checkout link on success even if diagnostic recording fails

#### Scenario: No evidence of a conflict

- **WHEN** neither returned field explicitly conflicts or the destination is outside these three markets
- **THEN** do not record a mismatch or alter checkout

### Requirement: Single currency code in product heading prices

On supported market links the product detail heading price SHALL show the live currency code exactly once without changing the formatted amount, market selection, structured data, feed or purchase behavior.

#### Scenario: Currency code in formatted price

- **WHEN** the formatted price already contains the product currency code
- **THEN** render that price without an additional code label

#### Scenario: Symbol in formatted price

- **WHEN** the formatted price uses a symbol without the product currency code
- **THEN** retain the existing small currency code label for the returned currency

#### Scenario: Ordinary product link

- **WHEN** there is no supported offer country
- **THEN** display the regular formatted price without an extra label
