## ADDED Requirements

### Requirement: Product detail estimated delivery notice

The product detail page SHALL present an in-stock estimated delivery notice in the purchase decision area below the product title and price (directly above Add to Bag and Buy Now on desktop, and above Gifts with purchase on mobile) for ordinary purchasable in-stock products that have a verified delivery window from Shopify. The storefront SHALL prefer the Shopify `custom.estimated_delivery` single-line text metafield and, when absent, extract an unambiguous standalone delivery note from the Shopify product description. When the delivery note is represented in the notice (or superseded by the metafield), the page SHALL remove that standalone delivery paragraph from the description body while preserving all other copy and order. The notice SHALL use a soft green In stock badge paired with the delivery window and SHALL NOT appear on Pre-order, on-hold, sold-out, Coming Soon, quote-only, or order-gift product pages, nor be duplicated in the mobile sticky buy bar.

#### Scenario: In-stock product carries a standalone delivery sentence in Shopify description

- **WHEN** an ordinary purchasable in-stock product has no `custom.estimated_delivery` metafield and its Shopify description includes a standalone sentence such as `* Estimated delivery within 10–15 calendar days of placing your order.`
- **THEN** the product detail page renders the Plan A1 `In stock` badge and `10–15 calendar days` delivery window once in the decision area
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

## MODIFIED Requirements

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
