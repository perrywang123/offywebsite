# Commerce Specification

## Purpose

Describe implemented commerce as of 2026-10-31. Shopify is the only commercial source. The approved authoritative-catalog change removes local product fallback and provides explicit unavailable states.

## Requirements

### Requirement: Product catalog

Commercial product facts SHALL come exclusively from successful Shopify responses in the selected market. Site configuration SHALL define the route-to-collection mappings, including the three original series and the seasonal `limited-christmas-edition` series, and merch ordering. Local product snapshots, local translated names and local commercial overrides SHALL NOT substitute for missing or failed Shopify data. A failed fetch SHALL NOT be represented as a successful empty catalog, a zero price or a sold-out product. Cache revalidation failures SHALL NOT expose stale product facts as current ones.

#### Scenario: Catalog reflects the current Shopify market

- **WHEN** the catalog renders successfully
- **THEN** its members and commercial fields come from Shopify in that market, without a hardcoded product count
- **AND** ordinary products use the same first-variant price and availability as detail and checkout, while the illustrated tote gift uses the shopper's verified selection for bag and checkout

#### Scenario: Shopify cannot be reached

- **WHEN** transport, authentication, GraphQL validation or required-field validation fails
- **THEN** the affected commercial surface shows an unavailable state without local products or prices

#### Scenario: Seasonal membership and release gate

- **WHEN** Shopify reports a product belongs to the seasonal collection
- **THEN** it is classified through registered series membership and is excluded from merchandise grouping
- **AND** its Coming Soon state and purchase eligibility continue to use the Shopify release and availability fields

### Requirement: Product detail

Product detail SHALL distinguish verified absence from upstream failure and SHALL show only Shopify-confirmed product facts. Configured handle redirects, own-product gallery, related-product and responsive purchase interactions SHALL remain available when their corresponding data loads successfully.

#### Scenario: Confirmed unknown handle

- **WHEN** Shopify responds successfully and explicitly returns no product
- **THEN** the API and detail page return not-found

#### Scenario: Detail request fails

- **WHEN** Shopify cannot resolve the request reliably
- **THEN** the page offers retry and navigation without an unverified name, image, price or purchase control, and does not report a false 404

### Requirement: Cart

The cart SHALL persist only local item identity and quantity in offy.cart.v1, merge duplicate adds and clamp quantities to 1–99. It SHALL preserve saved lines when verification fails, display a clear unavailable state, and restore line facts and totals only after Shopify verification. Confirmed missing or destination-ineligible identities SHALL remain until the shopper removes them; no unverified names, images or prices SHALL substitute for their facts. A cart with unresolved commercial facts SHALL NOT expose checkout or an apparently complete subtotal.

#### Scenario: Verification fails

- **WHEN** the product API is unavailable
- **THEN** saved lines remain in localStorage and the shopper sees a retry state instead of an empty bag

#### Scenario: Retry recovers

- **WHEN** verification succeeds after a failure
- **THEN** verified names, images, market prices and actionable checkout are restored

#### Scenario: Item missing in a new destination

- **WHEN** Shopify confirms no product for a saved identity in the new market
- **THEN** its identity/quantity remains removable and can recover after switching back; no complete subtotal or checkout is available until all remaining lines are verified and eligible

### Requirement: Checkout session (server-authoritative pricing)

All payment providers SHALL resolve commercial facts from Shopify before creating a checkout. Shopify failures SHALL stop checkout without charging a local or stale price. Client prices SHALL never be accepted. Existing USD restrictions for legacy Stripe/PayPal SHALL remain unless separately changed.

#### Scenario: Shopify unavailable before checkout

- **WHEN** any checkout provider cannot verify requested products and prices
- **THEN** it returns a service-unavailable result and creates no payment session

### Requirement: Shopify-hosted checkout provider

The UI SHALL explicitly select shopify. The provider SHALL resolve handles server-side to variant IDs, reject unresolved or unavailable/quote-only items with per-item reasons, and create a Storefront Cart in the visitor country and EN/ZH_CN language. It SHALL attach a return_url attribute and return checkoutUrl. Current provider does not forward the backup page's email/shipping input to Cart.

#### Scenario: Successful checkout preparation

- **WHEN** requested products resolve and Shopify Cart creation succeeds
- **THEN** the API returns a redirect to Shopify hosted checkout; Shopify owns the order and capture is unsupported

#### Scenario: Actionable refusal

- **WHEN** a product cannot be resolved or is unavailable
- **THEN** unknown_items/unavailable_items identifies the affected code, and no Cart is created for the rejected request

### Requirement: Checkout client behavior

The cart drawer and cart page SHALL share checkout preparation with duplicate-submission prevention. When commercial data cannot be verified, the client SHALL stay in the current context, preserve saved lines and offer retry without navigating to another page that depends on the same unavailable Shopify data. Item-specific 4xx refusals SHALL remain actionable.

#### Scenario: Transient preparation failure

- **WHEN** commercial verification or checkout preparation fails transiently
- **THEN** the shopper remains in context with a visible retry state and saved lines, without a misleading fallback checkout navigation

### Requirement: Purchase and gallery presentation

The own-product gallery SHALL switch between returned images and omit its thumbnail strip for a single image. Related products SHALL appear in the trailing grid, not the deleted sibling thumbnail strip. Merch SHALL have a display name without a nonexistent /collections/merch link. Sold-out cards SHALL show a pill and dim nonlinked media; their text link may still open the detail page.

#### Scenario: Mobile purchase states

- **WHEN** the PDP is in-stock, sold-out or upcoming below 768px
- **THEN** the sticky bar presents outlined Add to Bag plus primary Buy Now, two disabled controls with Sold out primary, or a reveal notice respectively

### Requirement: Legacy order capture

Stripe webhook SHALL verify its signature and persist only paid checkout completions. PayPal SHALL capture approved orders after checking USD amount against the server snapshot. Repeated provider order IDs SHALL not create duplicate orders. Current writes are not wrapped in one transaction and order numbers use a row count; these are limitations, not a concurrency guarantee.

#### Scenario: Idempotent completion

- **WHEN** the same provider order is finalized again
- **THEN** the existing order is reused rather than a second order being created

### Requirement: Order confirmation requires a high-entropy credential

Local confirmation SHALL accept Stripe session_id or PayPal order ID, never an enumerable OF-YYYY-NNNNNN credential. Local order tables SHALL NOT be described as Shopify order synchronization.

#### Scenario: Enumerable credential rejected

- **WHEN** only a sequential order number is supplied
- **THEN** the page reveals no matching order details

### Requirement: Post-purchase cart clearing

The legacy success page SHALL retain its existing bag-clearing behavior. Shopify return_url for buy-now intent SHALL carry source=buy-now and /checkout/return SHALL preserve the bag for this source. A tab-local marker set only before a valid checkout redirect SHALL also preserve a direct-purchase bag when merchant return configuration omits the query. A subsequent normal bag checkout SHALL replace that marker. Ordinary bag checkout return SHALL retain current clearing behavior. Storage failures SHALL NOT prevent checkout. Shopify return still requires merchant-side configuration beyond the Cart attribute, and this page SHALL NOT claim to verify payment.

#### Scenario: Hosted direct checkout return

- **WHEN** the Shopify return URL carries buy-now source or this tab last redirected to buy-now checkout
- **THEN** the return page preserves saved bag lines

#### Scenario: Hosted checkout return

- **WHEN** normal bag checkout returns without a buy-now marker, or the legacy success component mounts
- **THEN** it clears the bag as before

### Requirement: Commercial data unavailable states

The product APIs SHALL distinguish successful empty results, confirmed absence and upstream failure. Upstream failure SHALL return HTTP 503 with no commercial fallback and no-store caching. Storefront unavailable states SHALL support bounded, visible retry and remain keyboard-accessible without exposing internal provider errors.

#### Scenario: Empty is not an outage

- **WHEN** Shopify successfully returns an empty collection
- **THEN** the storefront renders a genuine empty state, not the outage presentation

#### Scenario: Unavailable is not zero

- **WHEN** a required price or currency cannot be verified
- **THEN** no amount or subtotal is displayed as a substitute

#### Scenario: Paginated catalog cannot be completed

- **WHEN** a later page fails or pagination proof is missing or cyclic
- **THEN** the read is unavailable rather than a successful partial catalog

### Requirement: Informational shipping copy in the bag drawer

A verified nonempty bag drawer SHALL show a starting rate of $15 USD and clarify that US shipping depends on order value, with final charges shown at checkout. The two statements SHALL form one visual group with a decorative outline cart icon and a subtle vertical divider; the icon SHALL be hidden from assistive technology, text SHALL wrap within narrow drawers, and the existing Checkout control SHALL remain visible and operable. Both statements SHALL remain the same across visitor markets and quantities. They SHALL NOT add shipping to the subtotal, convert the quoted USD amounts to the product currency, calculate the final fee or change checkout inputs. Shopify retains final shipping authority based on destination and order value. Empty and unavailable bag states SHALL remain unchanged.

#### Scenario: A bag in a non-USD market

- **WHEN** a verified GBP bag is opened with one or three items
- **THEN** both approved USD informational statements are shown while Subtotal remains the verified GBP merchandise subtotal without shipping

#### Scenario: A US bag reaches the quantity threshold

- **WHEN** a verified USD bag contains three or more items
- **THEN** the same two statements are displayed, without a client-calculated shipping charge or any change to the checkout request

#### Scenario: Narrow drawer layout

- **WHEN** the nonempty bag is opened at a 320px or 375px viewport
- **THEN** the icon, divider and copy fit without horizontal overflow, text wraps naturally and the Checkout action remains within the drawer viewport

### Requirement: Complete same-series recommendations

The product detail More from this series section SHALL render every other product from the complete successful current-market Shopify series query in the same display order as that series, excluding the current product and keeping the responsive grid. A validated source series MAY disambiguate overlapping memberships. Unassigned merchandise without an applicable series SHALL keep its own group. Product facts, gallery and purchase controls SHALL remain Shopify-authoritative.

#### Scenario: Series exceeds six other products

- **WHEN** Shopify returns more than six other products
- **THEN** all appear once in collection display order including items beyond the sixth position

#### Scenario: Current product or no other products

- **WHEN** the collection includes the current product
- **THEN** exclude it and omit the section if no others remain

#### Scenario: Recommendation read fails

- **WHEN** the Shopify collection read fails
- **THEN** keep the verified main product and omit unverified recommendations without local product substitutes

#### Scenario: Overlapping series

- **WHEN** a visitor follows a collection link to a member of multiple series
- **THEN** use that verified series for the recommendations while keeping the canonical product, commercial classification and purchase controls unchanged

### Requirement: Direct product checkout

A verified available PDP SHALL offer Add to Bag and Buy Now on desktop and in the existing mobile sticky bottom bar. Buy Now SHALL request exactly one unit of the current product using the shared Shopify checkout path, without adding, merging or clearing local bag lines. Server validation SHALL reject multi-item or non-unit buy-now requests. It SHALL retain the selected-country check, server-authoritative product resolution, diagnostic observations, Collabs context and consent-gated Meta event handling. Preparing a checkout SHALL NOT imply a paid order.

#### Scenario: Buy one while a bag exists

- **WHEN** Buy Now is activated with unrelated saved bag lines
- **THEN** only the current product and quantity one are submitted; the original bag remains unchanged, including on direct-checkout return

#### Scenario: Pending or failed preparation

- **WHEN** checkout is pending
- **THEN** both PDP actions are disabled and the primary action announces Opening Shopify checkout; a failure stays on the PDP with retry and preserved bag lines

#### Scenario: Destination or availability changes

- **WHEN** the server refuses a changed destination or unavailable product
- **THEN** the PDP offers refresh/review without navigating or silently changing the product or destination

### Requirement: Product buyer photos

The product detail page SHALL use the Shopify product metafield `custom.buyer_photos` as the source for its buyer photo gallery. The gallery SHALL preserve the order of usable Shopify image references. It SHALL display up to three square previews and provide access to the full set with keyboard and touch controls. The buyer photo lookup SHALL be independent of commercial facts and SHALL avoid persisting a previous photo list.

#### Scenario: Published photos exist

- **WHEN** Shopify returns one or more usable `MediaImage` references for the current product
- **THEN** OFFY in the wild displays those photos in field order and can open the selected image in the gallery

#### Scenario: Buyer photos are empty or unavailable

- **WHEN** the field is absent or empty, all references are unusable, or the photo lookup fails
- **THEN** the heading, photos and opening controls are omitted while independently verified product content and actions remain usable

### Requirement: Product overview and detail photography

The product detail page SHALL show the product name, with its market price or upcoming status, after the original Shopify gallery on narrow screens. The series link SHALL remain in the breadcrumbs when a series page exists, and the heading area SHALL omit the repeated series label. The page SHALL group all available Shopify description paragraphs after the gift and styling information, with compact spacing and without a separate heading or disclosure control. Verified size and materials guides SHALL follow in the product information column, retain their full aspect ratio and open in a dialog operable by touch and keyboard. The separate close-up section SHALL be hidden while its design is under review. The original Shopify gallery and series grid SHALL keep every previously accessible picture and product respectively.

#### Scenario: Shopify provides a longer product description

- **WHEN** the product has an introduction and additional description content
- **THEN** the page shows each description paragraph once in its original order in one visible group
- **AND** the group has no Full description title or collapse control

#### Scenario: A product belongs to a series

- **WHEN** the product belongs to a series with a collection page
- **THEN** the breadcrumb links to the series and the product name has no duplicate series label above it

#### Scenario: Details and guide images are available

- **WHEN** the selected product has verified close-ups and original size or materials guides
- **THEN** the page shows the available guides directly below the description and before the buyer photo and same-series sections
- **AND** The little details section is absent

#### Scenario: Optional editorial media cannot be verified

- **WHEN** the guide sources are empty or unavailable, even if close-ups exist
- **THEN** the supplementary photo section is omitted while the overview, original gallery and purchase actions remain usable

### Requirement: Verified product gift offers

The product detail page SHALL present only selected active Shopify automatic buy-X-get-Y discounts with a verified quantity requirement, a qualifying current product or variant, an unrestricted audience and an available reward in the current Storefront market. The gift heading and contents SHALL appear together without a collapse control. An unavailable rule, unsupported condition, missing access or unavailable reward SHALL suppress its tier. The gift section SHALL be omitted when no tier qualifies. Gift information SHALL be independent of checkout session creation and leave price, order and stacking decisions to Shopify. The gift section SHALL NOT display a default `"All eligible gifts are automatically included."` footnote when no custom campaign terms are configured in Shopify.

#### Scenario: Current product qualifies for an active gift

- **WHEN** the Shopify rule verifies the current product and the selected market has a matching available reward
- **THEN** the product page shows the title, tier name, image and required quantity on arrival without a collapse control
- **AND** each gift photo covers a 3:4 frame without side gutters

#### Scenario: The English gift disclosure uses the default copy

- **WHEN** the verified offers include a one-item threshold and the campaign has no custom terms
- **THEN** the one-item tier shows Buy Any OFFY and the gift section omits the default `"All eligible gifts are automatically included."` footnote
- **AND** any higher tier displays its Shopify quantity

#### Scenario: Campaign supplies explicit custom terms

- **WHEN** the Shopify gift campaign explicitly configures custom terms copy
- **THEN** the gift section displays that configured terms text below the gift grid

#### Scenario: A gift is inactive or unverified

- **WHEN** Shopify reports that the rule is inactive, context restricted, not applicable, or its rule or reward data cannot be verified
- **THEN** the product page omits that tier and remains usable with or without other offers

### Requirement: Scheduled product preview and purchase gate

The normal product route SHALL render the Shopify gallery and description of a storefront-readable product in preview. A product whose `custom.coming_soon` boolean is true SHALL use its `custom.release_date` date-time field to determine its launch. The product detail SHALL present Coming Soon, the known release date and the countdown in a compact row below the name, using America/New_York for the displayed date and the same Shopify instant for the countdown. The preview SHALL suppress recognized duplicate release copy when the structured time is known and keep other Shopify description content intact. Preview data SHALL omit purchase controls, commercial offers, and price tracking. The product's live release gate SHALL apply independently of the homepage card configuration. A fresh, market-specific variant availability read SHALL be required for purchases after the planned time.

#### Scenario: Before the scheduled time or time unannounced

- **WHEN** a Shopify product is marked Coming Soon and its launch time is in the future or unannounced
- **THEN** the product detail shows Coming Soon and the release time and countdown when known, or a date-to-be-announced notice when unknown
- **AND** the gallery stays beside the product information on desktop and above it on mobile
- **AND** the server withholds purchase eligibility and refuses checkout even if Shopify reports the variant available before the agreed time
- **AND** a product outside the configured series SHALL omit same-series recommendations in the preview

#### Scenario: The Shopify date and visible Eastern offset

- **WHEN** Shopify supplies a valid release instant in UTC or with an explicit offset
- **THEN** both the homepage card and detail page display the release in EST or EDT as appropriate
- **AND** both countdowns and machine-readable dates use the same Shopify instant

#### Scenario: Countdown expires

- **WHEN** the shopper reaches the scheduled time
- **THEN** the page rechecks Shopify without navigating away
- **AND** a product still marked Coming Soon without verified availability keeps checkout locked and exposes a retry, while products with verified availability use the regular purchase flow

#### Scenario: Shopify withdraws a preview

- **WHEN** Shopify disables Coming Soon or stops exposing the product to the Storefront API
- **THEN** the normal product availability, missing-product, or unavailable behavior applies to the corresponding verified response

### Requirement: Shopify product limit per order

The storefront SHALL enforce a one-unit limit per Shopify product per order when the product has the `limit-1-per-order` tag in Shopify Storefront. The merchant's Shopify checkout rules SHALL remain responsible for limits that depend on buyer identity or previous orders.

#### Scenario: A tagged product is viewed or added to the bag

- **WHEN** the live Shopify product has the limit tag
- **THEN** the product detail and any corresponding bag line show the one-unit limit
- **AND** the shopper may add one available unit and cannot increase it beyond the limit
- **AND** the existing availability and release rules govern whether purchasing is possible

#### Scenario: A saved bag already exceeds the limit

- **WHEN** a bag contains more than one unit of a tagged product
- **THEN** the shopper can reduce the quantity or remove the line without losing the rest of the bag
- **AND** the bag explains what to change before checkout

#### Scenario: The server receives an excessive quantity

- **WHEN** the requested lines total more than one unit of the same tagged Shopify product, including repeated lines or different variants of that product
- **THEN** checkout preparation SHALL identify the affected lines and SHALL NOT create a Shopify cart or return a checkout redirect

#### Scenario: One tagged unit or an untagged product is submitted

- **WHEN** the requested quantities satisfy each tagged product's limit and all existing checkout checks pass
- **THEN** the storefront SHALL prepare the original checkout lines and permit the existing hosted guest checkout flow

### Requirement: Shopify illustrated tote gift styles

The `offy-illustrated-tote-bag` product route SHALL present the responsive illustrated Style selector with two columns below 768px and four columns where desktop space allows. The Shopify Storefront option and its variants, order, images and availability SHALL be the sources for styles in the current market. The approved gift heading and eligibility copy SHALL identify the product as a gift. The page SHALL open on the product gallery until a shopper selects a style or visits a valid variant link. Browsing the gallery SHALL NOT change the selected variant. The gift SHALL have no standalone Buy Now action.

#### Scenario: The shopper selects a style

- **WHEN** the shopper selects a Shopify style using touch, mouse or keyboard
- **THEN** its image becomes the active gallery image, and the selected option and mobile action display the same style
- **AND** a saved or linked style is restored only when its variant still exists for the product

#### Scenario: A qualifying bag claims or replaces the gift

- **WHEN** the shopper selects an available reward variant and the bag contains at least three eligible paid pieces under the active Shopify rule
- **THEN** one gift row can be added or replaced, keeping only the product code, quantity and Shopify variant ID in saved bag data
- **AND** the bag displays the selected style and its market-verified image
- **AND** successful checkout preparation sends the selected variant as the Shopify cart line merchandise ID
- **AND** the storefront checks that Shopify preserved the chosen gift and requested paid quantities before redirecting

#### Scenario: Qualification or chosen style is invalid

- **WHEN** the active rule, three-piece threshold, one-use cap, reward variant or market availability cannot be verified, or the bag no longer meets the rule
- **THEN** the gift remains unclaimable and checkout with the gift is refused before Shopify cart creation
- **AND** the bag gives an actionable message and excludes the gift with a reselection or retry option
- **AND** an older gift line without a variant requires an explicit style selection

#### Scenario: The shopper submits repeated gifts or tries a legacy payment route

- **WHEN** a checkout request exceeds one tote across styles or sends the tote through a non-Shopify checkout route
- **THEN** the request fails before creating a payment session or Shopify cart

### Requirement: Shopify restocking shipping notice

Published products SHALL derive their temporary purchase status from the `custom.product_status` single-line text metafield. The storefront SHALL ignore letter case and surrounding whitespace and recognize both `restocking` and `redstocking`. The English storefront SHALL label a purchasable restocking product **Pre-order** on the surfaces specified below and show its expected shipping date from a valid Shopify `custom.expected_ship_date` date metafield. The date SHALL retain its calendar day in every time zone. Detail and bag views SHALL use **May take longer to ship** when no valid date is available. Product cards SHALL retain their links. The status SHALL leave price, quantity and eligibility subject to existing purchase rules.

#### Scenario: A product is purchasable during restocking

- **WHEN** Shopify returns a published, purchasable product with the restocking flag and an expected shipping date
- **THEN** homepage product cards, product and series lists, detail purchase areas, related products and the verified bag display the Pre-order badge and date
- **AND** Add to Bag, Buy Now and checkout follow the existing purchase rules

#### Scenario: A restocking product appears in the homepage roster

- **WHEN** a restocking product appears in the homepage's circular All Products roster
- **THEN** its thumbnail and name link to its product detail, with both the Pre-order badge and shipping estimate omitted

#### Scenario: A product is restocking without a valid shipping date

- **WHEN** a purchasable restocking product has an empty, malformed or unsupported expected date
- **THEN** the product remains purchasable and its detail and bag views show the Pre-order badge and general shipping notice

#### Scenario: A product has no applicable notice

- **WHEN** the status is absent, unrecognized or has an unsupported type, or a restocking product is in preview or unavailable to purchase in the visitor's market
- **THEN** the storefront follows existing availability and preview rules without a restocking estimate

#### Scenario: A restocking product is in draft

- **WHEN** Shopify no longer returns the product in the Storefront
- **THEN** the public product route and bag detail lookup treat it as absent and the live catalog omits it

### Requirement: Shopify SWAN QUEEN gift claim

The `swan-princess` route SHALL present SWAN QUEEN as a gift with a gallery and a bag-qualified claim action. The advertised minimum and eligibility SHALL come from the active Shopify buy-X-get-Y reward rule and current market product data. The gift and tote reward lines, unavailable items, and zero-priced purchases SHALL be excluded from qualifying unit counts. Each order in Offy SHALL allow at most one SWAN QUEEN. The claim action SHALL use the verified Shopify reward variant. The bag and storefront checkout API SHALL require the same verified rule and qualification. A hosted checkout redirect SHALL require Shopify to confirm the requested quantities and a zero final line total for SWAN QUEEN. Normal purchase and legacy payment actions SHALL be unavailable for this gift.

#### Scenario: The bag has fewer qualifying units than the rule requires

- **WHEN** the Shopify rule requires six units and the bag contains five eligible units
- **THEN** the gift detail shows the bag's progress and provides a link to continue shopping
- **AND** a request that includes the gift fails before creating a Shopify cart

#### Scenario: The bag qualifies and the reward is available

- **WHEN** the bag satisfies the live Shopify minimum and the shopper claims the gift
- **THEN** the bag contains one gift line and repeated claims keep one
- **AND** Shopify checkout opens only after the selected reward and eligible lines are confirmed and the reward total is zero

#### Scenario: The bag drops below the threshold or the reward is unavailable

- **WHEN** an existing gift loses eligibility, is sold out, or rules cannot be verified
- **THEN** the bag explains how to continue and excludes the affected gift with a reclaim or retry option
- **AND** the paid items remain available for checkout after resolving the gift

#### Scenario: Shopify reports a charge for a gift

- **WHEN** Shopify returns a cart containing the reward with a nonzero or unverified final line total
- **THEN** the shopper receives an actionable checkout error and stays in the bag

### Requirement: Consistent product attachment facts

The product detail page SHALL present confirmed Outfit and Glasses attachment facts in the existing styling information area above the description. It SHALL recognize the current Shopify notes that identify an attached outfit with unattached glasses, both attached, or an attached outfit alone. Each shown fact SHALL reflect its source note. The page SHALL remove a note from the description only if its content is fully represented in the styling area. Other copy SHALL retain its content and order.

#### Scenario: Both items are attached

- **WHEN** a Shopify note confirms that the outfit and glasses are securely attached
- **THEN** the Outfit and Glasses columns both read Securely attached
- **AND** the note appears only as styling facts

#### Scenario: Only outfit attachment is confirmed

- **WHEN** Shopify states that the outfit is securely attached and gives no glasses information
- **THEN** the styling area shows Outfit with Securely attached

#### Scenario: A description contains additional information

- **WHEN** a paragraph also describes an accessory outside the Outfit and Glasses facts
- **THEN** the page retains that paragraph intact

### Requirement: Shopify temporary purchase hold

A product published to the Shopify Storefront whose `custom.product_status` is `on hold` after normalization SHALL remain browsable. The English storefront SHALL display **Sold out** in product displays and at purchase entry points outside the homepage's circular All Products roster. The hold SHALL take precedence over preview and inventory state. The storefront SHALL neither offer Add to Bag or Buy Now for the held product nor offer a gift claim if it is a reward. The Shopify checkout provider SHALL re-read the state and refuse the held line before cart creation. This includes the normal bag path, direct purchase, and the legacy checkout entry. Held products SHALL be excluded from paid units that qualify the bag for a gift.

#### Scenario: A Shopify product still has inventory but is on hold

- **WHEN** Shopify reports the product as available for sale and its status is on hold
- **THEN** its link and description remain available and the purchase area displays **Sold out** with **No restock planned at this time.**
- **AND** the storefront does not accept purchases or gift claims for that product

#### Scenario: A held product appears in the homepage roster

- **WHEN** the circular All Products roster lists a held product
- **THEN** the thumbnail and name link to the product detail without a Sold out badge

#### Scenario: A product in the shopper's bag is put on hold

- **WHEN** verification of an existing bag finds an on-hold product
- **THEN** the affected line remains visible and removable with a Sold out label
- **AND** the bag prevents an increase in quantity or checkout with the item and asks the shopper to remove the sold-out items to continue

#### Scenario: A checkout request arrives with stale product facts

- **WHEN** the server reads an on-hold status for a submitted item
- **THEN** it returns a failure that identifies the affected item before creating a cart or redirecting
- **AND** the storefront describes the affected item as sold out

#### Scenario: A hold is removed

- **WHEN** a fresh read no longer finds a hold
- **THEN** the storefront follows the product's current Shopify stock, launch schedule and other purchase rules

### Requirement: Product detail estimated delivery notice

The product detail page SHALL present an in-stock estimated delivery notice in the purchase decision area below the product title and price (directly above Add to Bag and Buy Now on desktop, and above Gifts with purchase on mobile) for ordinary purchasable in-stock products that have a verified delivery window from Shopify. The storefront SHALL prefer the Shopify `custom.estimated_delivery` single-line text metafield and, when absent, extract an unambiguous standalone delivery note from the Shopify product description. When the delivery note is represented in the notice (or superseded by the metafield), the page SHALL remove that standalone delivery paragraph from the description body while preserving all other copy and order. The legacy generic 10–15 calendar day estimate SHALL be replaced with the approved destination transit time, with no invented dates for unknown destinations. Default shipping terms SHALL direct customers to order-value rates without promising a dispatch deadline. The notice SHALL use a soft green In stock badge paired with the delivery window and SHALL NOT appear on Pre-order, on-hold, sold-out, Coming Soon, quote-only, or order-gift product pages, nor be duplicated in the mobile sticky buy bar.

#### Scenario: In-stock product carries a standalone delivery sentence in Shopify description

- **WHEN** an ordinary purchasable in-stock product has no `custom.estimated_delivery` metafield and its Shopify description includes a standalone sentence such as `* Estimated delivery within 10–15 calendar days of placing your order.`
- **THEN** the product detail page renders the Plan A1 `In stock` badge and the applicable regional estimate after dispatch once in the decision area, replacing the legacy generic window
- **AND** removes that standalone delivery paragraph from the remaining description body
- **AND** keeps the mobile sticky buy bar free of duplicate delivery notices

#### Scenario: Shopify metafield overrides description delivery text

- **WHEN** an ordinary purchasable in-stock product provides a valid `custom.estimated_delivery` metafield value
- **THEN** the product detail page displays the metafield delivery window in the decision area
- **AND** suppresses any standalone delivery note in the description body to avoid duplication

#### Scenario: Non-in-stock product suppresses the in-stock delivery notice

- **WHEN** a product is Pre-order (`restocking`), `on hold`, unavailable / sold out, `Coming Soon`, or an order gift
- **THEN** the product detail page omits the `In stock` estimated delivery notice and retains that status's existing messaging and purchase rules

#### Scenario: Description contains mixed or conflicting delivery copy

- **WHEN** a delivery phrase shares a paragraph with other product story copy, or multiple conflicting delivery windows appear without a metafield
- **THEN** the page keeps those description paragraphs intact and does not fabricate or guess a delivery window

### Requirement: Optional gift recovery in the shopping bag

The cart page and drawer SHALL reconcile the tote and SWAN QUEEN independently. They SHALL remove confirmed invalid gifts from saved lines, totals and checkout and explain how to reclaim them. A temporarily unverifiable selection SHALL be preserved for retry but excluded from checkout with explicit labeling. The storefront SHALL NOT substitute a style, submit a gift alone, weaken any paid line check, or retry checkout automatically. It SHALL check the zero final line amount in the matching currency for each selected gift before redirecting.

#### Scenario: A gift becomes invalid

- **WHEN** a saved style is missing or conflicting, unavailable in this market, sold out, over the gift cap, or no longer qualifies
- **THEN** remove just that reward and offer a route to reselect, reclaim or continue shopping
- **AND** preserve every paid item and other valid gift and show an empty bag when no purchases remain

#### Scenario: A gift lookup temporarily fails or checkout rejects a gift

- **WHEN** gift lookup or rule verification fails independently of the paid catalog, or a gift fails final checks
- **THEN** provide an explicit way to proceed without the affected gift and allow a retry
- **AND** block unavailable, held, mixed-currency or over-limit purchases as before and continue server validation of submitted gifts

### Requirement: Bounded recovery for bag catalog reads

The bag product list SHALL allow at most one additional Shopify query per inbound request for a transient transport or server failure. It SHALL repeat only the failed read in the same destination, never a mutation, never cached commercial data and never outside the request budget. All final failures SHALL remain uncached 503 responses with sanitized diagnostic categories.

#### Scenario: Single transient failure

- **WHEN** one collection read fails temporarily and the fresh retry succeeds
- **THEN** use the verified fresh response once, without re-fetching healthy pages or changing destination

#### Scenario: Unverified data or exhausted budget

- **WHEN** a failure is permanent, throttled, carries Retry-After, has GraphQL or data validation errors, or the retry fails
- **THEN** preserve the failure state and do not use stale or partial product data
- **AND** never log tokens, payloads, raw URLs, client identifiers or credentials

#### Scenario: Other flows

- **WHEN** the expected market differs, or the caller is checkout, a product detail page or a feed
- **THEN** keep the existing destination and retry behavior unchanged

### Requirement: Production gift checks independent of the editor

An opted-in storefront SHALL retrieve gift conditions from a fixed private reader, using an independent signing key, live Shopify discount queries and no editor fallback. The reader SHALL reject arbitrary queries, unsigned requests and other routes. It SHALL have no editing routes, worker capability or database mount.

#### Scenario: Editor unavailable

- **WHEN** a shopper reaches a live tote or SWAN QUEEN threshold while the editor is offline
- **THEN** the storefront can check the current rules without contacting the editor and preserves the existing per-order and variant constraints

#### Scenario: Invalid rule transport

- **WHEN** only the editor key is available or the independent reader cannot authenticate or fetch the current rules
- **THEN** no unchecked gift is allowed and ordinary purchases without gifts remain possible
