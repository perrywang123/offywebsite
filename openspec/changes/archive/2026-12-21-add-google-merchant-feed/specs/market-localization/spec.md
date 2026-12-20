## ADDED Requirements

### Requirement: Read-only product market links

A supported product country query SHALL select one explicit offer for server rendering and hydration without persisting a new destination or silently repricing a saved bag. Ordinary links SHALL retain current localization.

#### Scenario: Market conflict

- **WHEN** a shopper with a different saved destination opens a GB product link
- **THEN** display the GB offer in GBP, require agreement before switching for purchase, and revalidate any bag on change
- **AND** preserve the checkout mismatch guard and offer the original market on cancellation

## MODIFIED Requirements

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
