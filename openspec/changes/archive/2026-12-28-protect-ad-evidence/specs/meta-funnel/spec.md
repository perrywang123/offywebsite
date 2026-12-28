## ADDED Requirements

### Requirement: Capacity-aware marketing evidence

The service SHALL keep at most 30 rolling days of consented event and linked order details with a 120,000-event safety ceiling. It SHALL preferentially remove only older passive page or product views, never a linked checkout, active job or purchase fact due to browsing volume. If no disposable observations exist, ingestion SHALL fail independently of commerce. Expiry and withdrawal SHALL still erase linked evidence. Only anonymous Shanghai-day event counts excluding internal traffic, without order, browser, source or payload fields, MAY survive detail expiry for at most 365 days. Admin reads SHALL disclose missing history and separate aggregate volumes from detailed attribution.

#### Scenario: Monthly volume and pressure

- **WHEN** a store exceeds 20,000 records in a month and ultimately reaches the larger bound
- **THEN** older signed checkouts and linked payments survive capacity cleanup, and the operator can identify partial coverage.

#### Scenario: Private lifecycle

- **WHEN** a visitor withdraws permission or an event expires
- **THEN** withdrawal removes live evidence without archiving it, and expiry retains at most anonymous daily event totals without inventing historical conversions.

### Requirement: Routable restricted Shopify tracking transport

The built app SHALL register the configured /__shopify tracking endpoints at the unchanged external path. It SHALL preserve the official SDK's consent, session and storefront context, limit forwarding to intended paths and omit private Offy credentials. Analytics failures SHALL NOT modify or delay a cart or Buy Now redirect.

#### Scenario: Official tracking request

- **WHEN** the configured SDK submits a permitted request to the built application
- **THEN** the route reaches Hydrogen with the expected method, body, query and allowed cookies while unrelated paths are not proxied.

### Requirement: Shopify resource landing observations

The storefront SHALL retain the global Shopify page view and publish a dedicated product or collection view through the existing Shopify analytics bus on eligible detail routes. It SHALL use genuine Shopify resource and variant IDs, vendor, variant title and current market money or the Shopify collection ID and handle. It SHALL NOT create substitute identifiers, make extra commerce queries, send conversion events, bypass consent or make page rendering depend on analytics availability.

#### Scenario: A marketing landing on a recognized template

- **WHEN** an ordinary product or collection detail page resolves with complete data and tracking enabled
- **THEN** the corresponding resource view is published once for that navigation, even if the component re-renders. The current URL remains available to Shopify including its query string.

#### Scenario: Incomplete resource or inactive tracking

- **WHEN** a resource lacks required data, tracking is disabled, or the browser SDK is unavailable
- **THEN** the storefront remains usable and does not manufacture a resource view. Gift-only routes do not claim a view of a default sale variant.

### Requirement: Single Purchase integration

Offy SHALL allow only AddToCart through its server delivery boundary and prevent historic or malformed Purchase or checkout jobs from reaching Meta. Checkout and Purchase SHALL remain owned exclusively by Shopify. The read-only audit SHALL distinguish verified local behavior from platform deduplication that requires paired evidence.

#### Scenario: Unintended job

- **WHEN** a queued job or decoded payload requests Purchase, InitiateCheckout or an unexpected event
- **THEN** no request for that event reaches Meta and active valid AddToCart jobs keep their own matching event IDs.
