## ADDED Requirements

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
