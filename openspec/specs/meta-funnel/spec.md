# meta-funnel Specification

## Purpose

Define optional consent-aware Meta storefront events, bounded server delivery and authenticated diagnostics while preserving Shopify checkout and its ownership of Purchase reporting.

## Requirements

### Requirement: Consented storefront funnel

The storefront SHALL optionally send PageView, ViewContent and AddToCart to one configured Meta Pixel, independently of Collabs. Shopify's existing official integration SHALL exclusively own Meta InitiateCheckout and Purchase. Offy SHALL record CheckoutReady only as local evidence. It SHALL honor Shopify analytics, marketing and data sharing permissions and GPC, fail closed while consent is unknown, avoid replaying pre-consent actions, and stop after withdrawal.

#### Scenario: Checkout preparation

- **WHEN** a consented cart or Buy Now checkout receives a valid Shopify redirect
- **THEN** Offy records local CheckoutReady with its signed diagnostic association, emits no Meta InitiateCheckout or Purchase, and preserves the redirect even if tracking fails.

#### Scenario: Consent denied

- **WHEN** marketing consent is absent or revoked
- **THEN** no Meta script, event, marketing cookie or CAPI payload is created for that action.

#### Scenario: Verified commercial values

- **WHEN** an event describes products
- **THEN** it uses current Shopify-derived values and currency; missing prices or mixed currencies omit monetary data, and no unverified catalog ID mapping is invented.

#### Scenario: New source and expired context

- **WHEN** consented navigation supplies a new valid ad source or the saved context expires
- **THEN** source fields are replaced as one context rather than merged across campaigns, unresolved macros are ignored, real click timestamps are not renewed by navigation, click matching older than 30 days is omitted, and no click ID is fabricated.

### Requirement: Durable critical event delivery

The service SHALL queue only AddToCart for CAPI, use the browser event ID/name for deduplication, encrypt matching identifiers at rest, enforce same-origin bounded ingestion, and keep tokens server-only. A bounded leased worker SHALL use finite retries and never execute commerce operations. Legacy queued checkout events SHALL be retained as suppressed evidence and never sent by the new worker.

#### Scenario: Old client or queued checkout event

- **WHEN** an old client posts InitiateCheckout or an old checkout job remains queued
- **THEN** no new CAPI checkout request is sent and the local record remains distinguishable from accepted Meta delivery.

#### Scenario: Retry and duplicate delivery

- **WHEN** ingestion repeats or delivery encounters a transient failure
- **THEN** only one outbox job exists per event ID, and retries retain the original ID and timestamp.

### Requirement: Diagnosis without invented attribution

Authenticated administrators behind existing ingress SHALL see redacted local observations, source IDs, delivery and checkout/order associations, filterable by an explicit Asia/Shanghai date window and source. Known internal tests SHALL be excluded by default and optionally inspectable. Counts SHALL not imply independent people or Meta attribution; currency totals SHALL remain separate. Accepted CAPI requests SHALL not be labeled ad-attributed purchases. Offy SHALL never emit Purchase on return pages or its worker.

#### Scenario: Scoped evidence

- **WHEN** an administrator filters an observation cohort or opens a journey
- **THEN** summary and rows use the same scope, same-browser evidence and matched order facts are distinguishable, and raw visitor IDs, click/browser cookies and secrets are not exposed.

#### Scenario: Checkout succeeds while tracking fails

- **WHEN** observation storage, signing, order reading or external transport fails
- **THEN** checkout retains its existing items, market, price, discounts and redirect; diagnostic failure does not block payment.

### Requirement: Signed read-only order evidence

With marketing permission the checkout MAY attach only an optional signed random diagnostic reference to Shopify cart attributes. A bounded incremental Admin API reader SHALL persist minimal order facts only when the signature and an existing consented checkout observation match. It SHALL upsert by order ID, distinguish paid/refunded/canceled/test facts, exclude tests by default, and store no buyer contacts, addresses or payment credentials. Shopify access failures SHALL not stop CAPI or the storefront. Retention SHALL be at most 30 days; withdrawal SHALL erase linked marketing order evidence and prevent its automatic re-import.

#### Scenario: Matching order and repeat scan

- **WHEN** Shopify returns an order with a valid reference linked to retained local evidence
- **THEN** the administrator can trace source → local checkout → Shopify order facts, repeated scans update that order once, and the result is labeled local reconciliation rather than Meta ad attribution.

#### Scenario: Invalid, missing or historical reference

- **WHEN** an order lacks a valid retained reference or marketing permission was withdrawn
- **THEN** no guessed marketing association or fabricated zero-revenue conclusion is produced.

### Requirement: Operator ad source setup

The admin SHALL provide a copyable Meta URL-parameter template for campaign, ad set and ad IDs and a concise operating checklist. It SHALL not publish advertisements, fabricate fbclid, or describe a manual parameter test as real paid-ad attribution.

#### Scenario: Attribution acceptance

- **WHEN** isolated or unpaid browser validation completes
- **THEN** it proves only those exercised stages; final paid-ad purchase attribution requires separately observed Meta Ads Manager evidence.

### Requirement: Read-only visual diagnostics

The authenticated admin SHALL expose daily event/browser trends, independent stage totals, same-browser sequential funnel, ad-source groups and AddToCart-only delivery health from all retained records matching global date/source/ad/test filters. Event/status/stage detail filters SHALL not alter the analytics scope. Graphs SHALL have accessible numeric equivalents, responsive layouts and explicit units, Shanghai time and retained-data limitations. A ViewContent at most two seconds before the first PageView MAY count only when both observations have the same page path, to tolerate page initialization ordering; genuinely missing or out-of-order prerequisites SHALL remain excluded.

#### Scenario: Daily and period distinct counts

- **WHEN** a browser visits repeatedly on multiple days and there are more than 30 observations
- **THEN** daily event counts and daily browser distincts include all matching records, period distincts count that browser once, and pagination does not change charts.

#### Scenario: Sequential progression and Buy Now

- **WHEN** matching observations contain PageView, later ViewContent and later signed CheckoutReady, optionally followed by an in-window matched paid order
- **THEN** each browser counts once in each reached sequential stage, AddToCart is optional, and absent/out-of-order precursors or out-of-window orders are not fabricated into the funnel.

#### Scenario: Same-page initialization inversion

- **WHEN** a product view precedes the first page view by at most two seconds on the same path
- **THEN** the recorded product view and its later matched checkout/order may progress through the funnel; an inversion across different paths or beyond two seconds does not qualify.

#### Scenario: Source changes and local evidence

- **WHEN** an operator filters an ad or views ad groups
- **THEN** grouping uses recorded source IDs with per-group distincts, unlabelled traffic is not called organic, and neither those groups nor matched payment facts are labelled Meta final attribution.

#### Scenario: Unknown evidence and delivery health

- **WHEN** Shopify order sync is unconfigured, unsuccessful or stale, or no CAPI jobs exist
- **THEN** unavailable payment or acceptance ratios show unknown rather than zero or 100%, and only AddToCart jobs contribute to delivery health while refunds/currencies remain explicit.

#### Scenario: Stage evidence drill-down

- **WHEN** an administrator opens a stage and then an observed browser journey
- **THEN** detail pagination is limited to that cohort, server-only visitor identifiers are not exposed, and existing event/checkout/order evidence remains available without writes or new external commerce calls.

### Requirement: Bounded browser observation retry

Consented browser observations SHALL use at most 50 in-memory jobs with normal concurrency at most two, three attempts per job and a 60-second lifetime. Network failures, timeouts, 429 and 5xx MAY retry with the same event ID, occurrence time and body; other 4xx SHALL terminate. Pixel emission SHALL occur only once per observed action. Withdrawal, disabled tracking, expired context or changed browser identity SHALL cancel pending work. No retry SHALL block shopping or replay pre-consent actions.

#### Scenario: Lost ingestion response

- **WHEN** the browser retries after an unknown server acceptance result
- **THEN** the original event ID is reused, the server keeps one observation/outbox job, and no additional Pixel action is emitted.

#### Scenario: Revoked permission or changed identity

- **WHEN** permission is withdrawn or a queued observation no longer belongs to the active browser context
- **THEN** queued retries are canceled and in-flight transport is aborted where possible without creating a replacement identity.

#### Scenario: Leaving with unstarted cart observations

- **WHEN** a document becomes hidden or receives pagehide with pending work
- **THEN** a best-effort first-party keepalive flush MAY exceed the ordinary two active requests only for never-started, fresh, consented AddToCart observations, with a maximum of six extra in-flight requests and a 32 KiB combined body budget
- **AND** do not force retries, start duplicates on repeated lifecycle notifications, persist jobs, or replay the Pixel

### Requirement: Internal observations remain local

Sources tagged `utm_source=offy_validation` or `utm_medium=internal_test`, case-insensitively, SHALL remain inspectable local observations but SHALL not load or emit Meta Pixel events, create CAPI matching payloads or be delivered by the worker. Existing unsent internal jobs SHALL become suppressed with payloads removed. Historical accepted deliveries SHALL not be rewritten as unsent.

#### Scenario: First load and internal navigation

- **WHEN** a permitted browser enters a tagged internal visit and navigates to an untagged product page
- **THEN** the retained internal source suppresses Pixel and CAPI while local event and checkout evidence remain available under the existing test filter.

#### Scenario: Older browser or worker queue

- **WHEN** an older browser posts an internally tagged AddToCart or an internal pending/sending job exists
- **THEN** the server suppresses external delivery independently of the browser version and removes its matching payload.

### Requirement: Consistent recorded source normalization

New valid source labels SHALL replace the previous labels as a whole. Empty or invalid labels SHALL not erase the last valid labels. For `meta`, `facebook`, `instagram`, `fb` and `ig` with `paid_social` or `paid`, missing campaign, ad and ad-set IDs MAY be derived from numeric `utm_campaign`, `utm_content` and `utm_term` respectively. IDs SHALL have one to thirty digits and valid explicit IDs SHALL take precedence. Ingestion, historical read filters, source groups and evidence views SHALL use the same normalization without rewriting historical records. Saved labels SHALL be described as recorded source evidence. They SHALL NOT be represented as a verified association between a later unknown click and an ad or as final Meta attribution.

#### Scenario: New click without source labels

- **WHEN** a consented page supplies a genuine new fbclid but no valid source labels
- **THEN** the real click timestamp is captured once and last valid labels remain available as local source evidence, without asserting that those labels identify the new click.

#### Scenario: Historical UTM-only record

- **WHEN** a retained observation contains numeric Meta paid UTM values without explicit ID fields
- **THEN** ad and campaign filters and grouped counts find the same record and expose normalized IDs, and unrelated or nonnumeric UTM values do not generate an ID.

### Requirement: Search Shopify orders by recorded advertising source

The authenticated diagnostic workspace SHALL show each retained Shopify order matched by the signed checkout reference with its order number, recorded ad and campaign IDs when present, Meta click indicator, checkout time and Shopify payment time. Exact order-number search SHALL find matching evidence in the retained window. List filtering SHALL support either checkout or confirmed payment date in Asia/Shanghai. The workspace SHALL continue to exclude internal and Shopify test evidence by default. A click indicator alone SHALL NOT generate an ad ID. Orders with missing evidence SHALL NOT be classified as organic.

#### Scenario: Checkout and payment on different days

- **WHEN** a signed checkout and its order's confirmed payment fall on different calendar days in Asia/Shanghai
- **THEN** the order is found by either matching day and time basis, and the row shows both times.

#### Scenario: Unknown source or time

- **WHEN** an order has no usable ad ID or Shopify supplies no confirmed payment timestamp
- **THEN** the workspace shows the available click evidence and the missing field, and payment date filters do not substitute the order creation time.

#### Scenario: Existing orders and repeated scans

- **WHEN** the database upgrades or an order is re-read after a refund
- **THEN** the existing worker resumes or starts a bounded one-time rescan of retained orders, obtains payment time from successful Shopify sales and captures, and retains one evidence row per order.

### Requirement: Supplement exact order searches with Shopify visit evidence

The authenticated Meta diagnostics order search SHALL use retained, signed Offy evidence first. When that evidence has no ad ID or no local order exists, an exact order-number search SHALL read the matching recent Shopify order and its recorded visitor journey using the existing order access. Period lists and funnel statistics SHALL remain based on local evidence. The lookup SHALL disclose the sales channel when provided, identify the source of the displayed ad ID, and distinguish missing data, conflicting IDs, an incomplete journey and an unavailable Shopify response. It SHALL exclude test orders by default and return only order facts and sanitized advertising evidence.

#### Scenario: Shop order with a recorded ad ID

- **WHEN** Shopify returns an exact recent Shop order with a complete visit history that identifies one Meta ad in paid traffic
- **THEN** the order lookup displays that ID as Shopify visit evidence, with no invented Offy checkout time or change to the funnel totals.

#### Scenario: Shop order without supporting evidence

- **WHEN** Shopify returns an exact recent Shop order without a distinguishable ad ID
- **THEN** the order lookup displays its sales channel and the available click evidence or unknown source, without assigning an ad or classifying the order as organic.

#### Scenario: Shopify is unavailable or returns multiple ad IDs

- **WHEN** the Shopify lookup fails, a visit history is incomplete, or it identifies multiple distinct paid Meta IDs
- **THEN** any signed local evidence stays visible and the administrator sees the relevant lookup status without a newly assigned ad ID.

#### Scenario: Orders with a local ad ID or a list request

- **WHEN** an exact search has a locally recorded ad ID or the administrator views a date-based list
- **THEN** the result is served from local evidence without a Shopify journey request.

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

### Requirement: Three-source advertising comparison

The authenticated administrator SHALL be able to explicitly read a bounded Shanghai calendar period of OFFY events and independent Shopify orders created in that period, alongside Meta account reporting. The report SHALL disclose time basis, account scope, partial retention, and failures. It SHALL exclude tests, unpaid and cancelled orders, keep refunds and currencies separate, and never infer Meta order identities from aggregate counts.

#### Scenario: Attribution evidence is incomplete

- **WHEN** an eligible paid order has no signed checkout, lacks a credible paid Meta source, has conflicting ad identifiers, or is absent from the supplied ad report
- **THEN** the reason remains visible with the order number, separate from unambiguous matches. No proportional allocation or personal details are included.

#### Scenario: One source is unavailable

- **WHEN** a platform is unconfigured, fails, or returns an incomplete page sequence
- **THEN** that source is marked unavailable without representing a partial total as zero. The remaining independent evidence stays usable.

### Requirement: Read-only Meta inputs and boundaries

The service SHALL use only the configured ad account and a dedicated credential for bounded Insights GET requests. An operator MAY supply an ad-level CSV locally in the browser with explicit period, currency and attribution context. Advertising identifiers SHALL remain strings. Overlapping totals, unknown metric types and incompatible time scopes SHALL NOT silently contribute to the same comparison. Only the website purchase metric can form a website comparison.

#### Scenario: Operator compares a platform report

- **WHEN** a valid website report matches the selected period and reporting time zone
- **THEN** spend, impressions, link clicks, website purchases and the signed-order comparison are displayed without combining channels or claiming the difference is lost orders.

#### Scenario: Isolation

- **WHEN** the ordinary dashboard loads or checkout is used
- **THEN** comparison requests do not run. The CSV never leaves the browser and credentials, raw URLs, customer details and checkout references never appear in the response.

### Requirement: Bounded read-only comparison inputs

Every Shopify comparison page SHALL use the same quoted UTC start (inclusive) and end (exclusive) derived from the selected Shanghai dates. The CSV reader SHALL recognize the supported Chinese and English ad headers without guessing a website metric or weakening account and reporting time confirmation.

#### Scenario: Order spans the Shanghai day boundary

- **WHEN** the interval covers multiple pages
- **THEN** every page uses both quoted UTC timestamps, and a returned order outside the interval makes the Shopify comparison unavailable.

#### Scenario: Ads Manager exports Chinese columns

- **WHEN** the operator selects a Simplified Chinese ad-level export with 购物次数 and no website purchases column
- **THEN** preserve the ad identifiers and original currency, treat the metric as total purchases only, and leave the website purchase difference unset. Reject aliased duplicate columns, repeated ads and mixed accounts.

### Requirement: Independent seven-day website comparison

An explicit authenticated comparison SHALL keep the original Meta website purchase metric and request a separate seven-day click-only website metric for the same ad IDs, period and conversion time. It SHALL NOT infer seven-day counts from other action aliases, a combined attribution window, total purchases, or a partial or failed response.

#### Scenario: Distinct definitions

- **WHEN** both reports are complete for the same ads
- **THEN** the administrator can see both, and the primary difference uses only the seven-day click-only metric and verified, in-window local evidence. The historic label comparison remains separately identified.

#### Scenario: Missing seven-day evidence

- **WHEN** one metric, an ad, a page, a reliable click timestamp or a source is unavailable
- **THEN** the corresponding comparison is marked incomplete or unavailable, without zero-filling a missing report, estimating dates, or discarding the independent original report.

### Requirement: Bounded paid-click evidence

While marketing permission is granted, the storefront SHALL keep the first and latest paid ad ID and click time within the current bounded tracking context. A click must have a paid source, one unambiguous ad ID and a contemporaneous click marker on the same arrival. It SHALL NOT combine old labels with a new click, redate the same click on navigation, silently change ad ownership, or restore previously withdrawn tracking. The server SHALL restrict touchpoint evidence to allowed fields, valid ordering and plausible times. Only authorized reports may expose the reduced evidence.

#### Scenario: Multiple ads or an old label

- **WHEN** different paid ads precede an order, the most recent source is ambiguous, or a historical checkout only has a retained label
- **THEN** the report identifies the available evidence separately and excludes ambiguous or undated cases from confirmed seven-day matches. A click more than seven days before order creation is excluded.

#### Scenario: Checkout continuity

- **WHEN** permission is missing or revoked, storage fails or optional metadata is malformed
- **THEN** shopping and checkout remain available, no unauthorized tracking is added and no extra Purchase event is sent.

### Requirement: Read-only URL and checkout diagnosis

The operator SHALL be able to review the ad IDs and destination parameter status from a read-only configuration export and to distinguish missing checkout references, unverified linkage, missing retained events and verified linkage independently of marketing attribution. No report SHALL include customer identity, raw landing URLs, real click identifier values, credentials or signed checkout references.

#### Scenario: Incomplete exports

- **WHEN** a creative lacks a visible destination, omits required labels, repeats conflicting values, references another ad, or is absent from the export
- **THEN** operators can distinguish those states and do not assume that every blank field is a broken live link.

#### Scenario: Unlinked orders

- **WHEN** a paid order lacks a verified checkout association
- **THEN** show only observed evidence and its limitations. Never fabricate consent or infer order ownership from amount, time or name alone.

#### Scenario: Signed reference with no retained event

- **WHEN** a unique reference has no order proof after the ordinary key-only read
- **THEN** a bounded read-only lookup may verify only these references with an already existing key. It must not create a key, persist values, infer a paid link or recover deleted tracking. Failed supplemental reads must keep the primary report available.

#### Scenario: Explicit metric in a results export

- **WHEN** a CSV includes the exact offsite website purchase indicator and a distinct seven-day click results column
- **THEN** the explicit row count is available separately. Other metrics and empty rows stay unknown. A partial selection never becomes a full-account total or a computed gap.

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

### Requirement: Live read-only comparison on opening

An authenticated operator opening the comparison SHALL request all available sources for the applied Shanghai interval without uploading a file. While visible the report SHALL periodically refresh, allow retry, and discard responses for stale dates. The ordinary closed dashboard and shopping flows SHALL NOT start these reads. Account-level results, verified checkout observations and click-window confirmations SHALL remain separate. Missing or stale evidence MUST NOT become an inferred match, a zero total or a live result.

#### Scenario: Date changes or unavailable source

- **WHEN** a different interval is applied while open, an old response arrives, or an upstream fails
- **THEN** only current successful inputs are shown with source status and missing comparisons are explicitly unavailable.

#### Scenario: Optional overrides

- **WHEN** a user chooses an export
- **THEN** its source is explicit and the file stays in the browser. Removing it restores the available API view.

### Requirement: Account-scoped automatic creative diagnostics

A dedicated Meta grant SHALL be checked for ads_read and absence of extra privileges except public_profile. The server SHALL use bounded GETs to the configured account for reported ads and inspect returned destinations, carousel and dynamic URLs, and URL tags without visiting destinations. The browser SHALL receive only the diagnostic projection. No API failures, unknown creatives, unpublished settings, or incomplete exports SHALL modify payment attribution. No integration may change advertising, customer or order data.

#### Scenario: Incomplete or conflicting creative

- **WHEN** an ad is missing, its links cannot be read, or its tags are inconsistent
- **THEN** show an explicit unresolved, incomplete or conflict state. Preserve valid report rows and do not disclose raw URLs, cookies or credentials.

#### Scenario: Restricted token

- **WHEN** a token is missing, invalid or has excess scope
- **THEN** avoid dependent calls and report the connection problem without a stale or simulated fallback.

### Requirement: Read post buttons and reported archived ads

The server SHALL include the top-level creative call-to-action link alongside existing destinations, remove duplicate URLs and inspect URL tags without navigating to them. Only unresolved IDs in the requested account's completed report MAY be checked with an additional bounded archive query. Identifiable archived creatives SHALL be marked in the link diagnostics. A failed archive lookup MUST NOT erase known results or imply that a URL lacks parameters.

#### Scenario: A post only exposes its button

- **WHEN** a post has no nested destination and exposes a website button or an external profile button
- **THEN** inspect the website URL and its tracking tags or label the external destination separately without returning the URL to the browser.

#### Scenario: A reported ad is absent from the ordinary listing

- **WHEN** the account's archived listing returns the missing ad with the expected account, ID and archived status
- **THEN** label it archived and check its destinations. If no reliable result is available, keep it unresolved and do not count it as missing parameters.

### Requirement: Read sparse click-window action rows

Meta reporting SHALL accept a requested 7-day click breakdown that omits a generic value. A website purchase action present in a report MUST include that report's own requested count. Breakdown fields SHALL NOT replace ad-set totals and SHALL NOT be used to attribute an individual order.

#### Scenario: Sparse breakdown fields

- **WHEN** a complete click report contains action rows with an explicit 7-day count and no generic value
- **THEN** return the separately validated website click purchases alongside unchanged ad-set totals.

#### Scenario: Missing requested field

- **WHEN** a website purchase metric is present but lacks its requested count
- **THEN** treat the affected report as unavailable. Preserve a valid primary report when only the secondary window fails.

### Requirement: Read verified orders from the current management origin

The local comparison utility SHALL authenticate only at the current HTTPS management origin, require a fresh session after cutover and only read verified order summaries after authentication. It MUST NOT forward an old session or follow redirects, persist passwords, substitute offline records or represent an unavailable connection as zero matched orders.

#### Scenario: Management session expired

- **WHEN** the authenticated order read fails
- **THEN** mark the OFFY source unavailable, suppress OFFY comparisons and retain other successful sources independently.

### Requirement: Prioritize paid website link checks

The authenticated link panel SHALL match the selected report to current link findings by exact ad ID. It SHALL distinguish positive spend with observed incomplete or conflicting website tags from unverified, external and complete links. It SHALL show affected spend in report currency relative to all reported spend and allow focusing on paid items needing review, keeping archived items identified. It MUST NOT change order evidence, infer lost orders or fetch new data when filtering.

#### Scenario: A report contains mixed destinations

- **WHEN** there are paid ads with incomplete tags, unresolved links, duplicate names and archived ads alongside unpaid ads
- **THEN** count each affected paid ad once by ID, order the review by spend, show unverified coverage separately and keep the full list accessible.

#### Scenario: No trustworthy denominator

- **WHEN** the report lacks positive spend, the report has not been confirmed or links could not be read
- **THEN** do not present a percentage based on unavailable evidence. Preserve any independent diagnostics.

### Requirement: Distinguish an explicit Meta API block

The server SHALL recognize Graph errors with code 200 and subcode 5258005 as blocked access, separately from grant mismatch or a transport failure. It SHALL stop when the preflight cannot confirm the read-only grant, omit provider messages and keep independently verified subjects readable. The panel MUST NOT advise widening permissions or infer a blocked ad account or missing orders from this error.

#### Scenario: Meta blocks the preflight after a successful previous report

- **WHEN** the dedicated reader receives the explicit blocked response on scope or identity validation
- **THEN** return a sanitized blocked status and no live report or links without fetching Insights. Retain the separate Shopify and OFFY results and make verification guidance visible.

### Requirement: Diagnose CAPI at the sending role

Authenticated diagnostics SHALL separate sender configuration from synchronized AddToCart receipts. A non-sending host SHALL NOT report its own disabled CAPI switch as storefront configuration. The read MUST NOT disclose credentials, identifiers or payloads in the summary, trigger delivery or change checkout and Purchase ownership.

#### Scenario: Active remote sender evidence

- **WHEN** the active split admin has caught up to the latest heartbeat within 60 seconds
- **THEN** show a site-wide rolling 24-hour summary of non-test AddToCart events independent of report filters, distinguishing receipts, queued, failed and unconfigured events, and the latest receipt time
- **AND** identify the storefront sender and distinguish receipt from deduplication and attribution

#### Scenario: Uncertain or idle remote sender

- **WHEN** synchronization is missing, stale, behind, from the future or inactive
- **THEN** show unconfirmed status without inferring sender health from past receipts
- **WHEN** current synchronization has no eligible events
- **THEN** show no sample without inferring an outage or success

#### Scenario: Local sender

- **WHEN** the process owns CAPI delivery
- **THEN** retain local configuration diagnostics and test-mode warnings

#### Scenario: Local read-only verification

- **WHEN** the local operator checks one Shanghai reporting day with the existing temporary OFFY session
- **THEN** permit only a fixed authenticated diagnostics GET for that date with internal tests excluded, return only validated numeric receipt aggregates and the observation time, and withhold incomplete or inconsistent results

### Requirement: Preserve valid zero-spend insights with omitted impressions

For an otherwise valid Meta API report the comparison SHALL accept an omitted impressions field only when the row has explicit valid zero spend. The panel SHALL distinguish missing impressions from an explicit zero and label any partial subtotal with coverage. Independently validated spend, clicks, website purchases and link diagnostics SHALL remain available. The system MUST NOT infer a missing seven-day click breakdown or assign credit to an order from spend alone.

#### Scenario: Inactive ads and later conversions

- **WHEN** zero-spend rows omit impressions, including rows with valid conversion actions
- **THEN** retain the rows and independent metrics, show missing impressions as unknown and show a known subtotal only for the rows that reported impressions

#### Scenario: Invalid data stays unavailable

- **WHEN** impressions are missing on a positive-spend row, explicitly malformed, or the primary report is incomplete
- **THEN** keep that report unavailable without substituting zeros, cached rows or historical orders

### Requirement: Order-led advertising workspace

Authenticated operators opening the advertising route SHALL see ad performance first, with navigable order attribution, on-site analytics and tracking health. Performance and orders MUST share one applied Shanghai date range and read-only comparison, distinguish Meta website purchases, verified OFFY matches and Shopify money, and preserve the existing import and evidence tools. The approved interface MUST NOT bundle sample records or treat an unavailable source as zero.

#### Scenario: Ad to order and back

- **WHEN** a verified paid SiteLink checkout with consistent ad ID and a conflicting first and last visit order are reviewed
- **THEN** only the eligible order contributes to the matching ad, both remain searchable, and the order detail explains source, linkage, payment, conflict and time-window limits with currencies and refunds separate

#### Scenario: Missing inputs and quiet periods

- **WHEN** a source fails, an operator changes dates, or a valid report has no spend
- **THEN** show only current evidence, preserve independent sources and distinguish unavailable metrics, partial click reporting and known zero spend without changing dates silently

### Requirement: Separate tracking and advertising facts

A protected health view SHALL separate sender receipts, sync, reported Meta coverage and Shopify purchase ownership from ad matches. Meta quality reads MUST require existing read-only scope and configured pixel, accept only allowlisted aggregate fields via GET and fail independently. No diagnostics may resend events or interpret aggregate counts as per-order deduplication.

#### Scenario: Meta quality is unavailable

- **WHEN** the grant, pixel or aggregate response cannot be verified
- **THEN** leave the affected indicators unknown without substituting sample numbers or breaking existing sender and receipt drilldowns

### Requirement: Task-grouped admin navigation

The shared admin navigation SHALL group available sections by task, keep the current page apparent on mobile and desktop, and omit internal ordinal numbers and footer accounting prose.

#### Scenario: Different accounting modes

- **WHEN** an operator opens an admin route in either supported accounting mode
- **THEN** the appropriate routes remain reachable without exposing disabled sections, and the account and sign-out controls remain accessible
