## MODIFIED Requirements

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
