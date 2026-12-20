## MODIFIED Requirements

### Requirement: About and support content

/about SHALL render the current owner-supplied About PSD as a brand invitation: Where She Came From, its four manifesto paragraphs, the complete OFFY illustration paired with the original Gia portrait, and the EXPLORE OUR STORY link to /our-story. The previous long story, future-IP, collaboration and retired stockists blocks SHALL NOT render on /about. The user-supplied creator narrative belongs on /our-story; it SHALL NOT restore the retired The Makers block. FAQ SHALL contain eleven structured English answers in three parts, native details/summary and question numbering restarted per part. Shipping Q1 SHALL be `How much does shipping cost?`. Its answer SHALL describe US shipping by order amount in USD, with $15 up to $120, $20 from $120.01 to $350, $60 from $350.01 to $600 and $100 from $600.01. The FAQ SHALL state only the estimated transit after dispatch without promising any processing deadline, including 10–20 business days for the US. Pre-orders SHALL follow their own shipping schedule. Other support topics remain unchanged. Questions SHALL be collapsed by default and FAQ structured data SHALL contain the same eleven questions and answers.

#### Scenario: FAQ formatting

- **WHEN** an answer is expanded
- **THEN** its paragraphs and bold segments match the current FaqPart data rather than an unformatted plain-text paragraph

#### Scenario: Shipping-cost question

- **WHEN** the FAQ page first loads
- **THEN** Shipping starts with the collapsed approved Q1 followed by the previous dispatch question as Q2, with all four rate bands available on expansion

#### Scenario: About story invitation

- **WHEN** a visitor opens /about
- **THEN** the four supplied manifesto paragraphs and original paired images are visible, with an EXPLORE OUR STORY link to /our-story and no obsolete About modules

## ADDED Requirements

### Requirement: Consistent public shipping guidance

The storefront SHALL make the confirmed US 10–20 business day transit estimate after dispatch clear on the shipping policy page. Any correction SHALL be scoped to the known contradictory example and obsolete processing promises in sections 2.1 and 7.4 and preserve sanitization, unavailable behavior and the other policies.

#### Scenario: The underlying shipping policy changes

- **WHEN** the known incorrect US example is no longer present
- **THEN** future Shopify policy content is not rewritten
