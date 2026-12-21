## ADDED Requirements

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
