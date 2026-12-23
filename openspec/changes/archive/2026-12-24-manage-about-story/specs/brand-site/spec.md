## MODIFIED Requirements

### Requirement: About and support content

By default /about SHALL render the current owner-supplied About PSD as a brand invitation: Where She Came From, its four manifesto paragraphs, the complete OFFY illustration paired with the original Gia portrait, and the EXPLORE OUR STORY link to /our-story. The previous long story, future-IP, collaboration and retired stockists blocks SHALL NOT render on /about. The user-supplied creator narrative belongs on /our-story; it SHALL NOT restore the retired The Makers block. FAQ SHALL contain eleven structured English answers in three parts, native details/summary and question numbering restarted per part. Shipping Q1 SHALL be `How much does shipping cost?`. Its answer SHALL describe US shipping by order amount in USD, with $15 up to $120, $20 from $120.01 to $350, $60 from $350.01 to $600 and $100 from $600.01. The FAQ SHALL state only the estimated transit after dispatch without promising any processing deadline, including 10–20 business days for the US. Pre-orders SHALL follow their own shipping schedule. Other support topics remain unchanged. Questions SHALL be collapsed by default and FAQ structured data SHALL contain the same eleven questions and answers.

#### Scenario: FAQ formatting

- **WHEN** an answer is expanded
- **THEN** its paragraphs and bold segments match the current FaqPart data rather than an unformatted plain-text paragraph

#### Scenario: Shipping-cost question

- **WHEN** the FAQ page first loads
- **THEN** Shipping starts with the collapsed approved Q1 followed by the previous dispatch question as Q2, with all four rate bands available on expansion

#### Scenario: About story invitation

- **WHEN** a visitor opens the default /about
- **THEN** the four supplied manifesto paragraphs and original paired images are visible, with an EXPLORE OUR STORY link to /our-story and no obsolete About modules

### Requirement: PSD story narrative and navigation

By default /our-story SHALL preserve the complete current IP story PSD narrative and source artwork in its original sequence: black-and-white banner, creator introduction and quote, OFFY origin and Briar Island, four sketch panels, three first-person reflections, and collection/IP notice. Narrative SHALL be native semantic HTML, with one h1, numbered h2 chapters, h3 subheadings and a blockquote. The source's repeated World of OFFY chapter title and two different Gia passages SHALL remain. Clear accidental text artifacts MAY be corrected without rewriting the story. Mobile SHALL reflow the creator section and sketch panels into a readable single column and separate the large prototype from the character roster; text SHALL not be baked into a long-page image or clipped by fixed heights.

Both pages SHALL preserve the shared storefront shell, use their own canonical/OG metadata, and keep the content visible without JavaScript animation. /our-story SHALL be listed in the sitemap and offer top/bottom Back to About links that work after direct entry.

#### Scenario: Read the full story

- **WHEN** EXPLORE OUR STORY is activated by pointer or keyboard
- **THEN** the real /our-story page loads with all supplied narrative and original assets, and Back to About returns to /about

#### Scenario: Mobile narrative and large text

- **WHEN** the pages are viewed at 320px or text is enlarged to 200%
- **THEN** paragraphs remain readable without horizontal overflow or image/text overlap, artwork preserves its aspect ratio, and the CTA and return links remain operable

#### Scenario: Independent metadata

- **WHEN** either page is indexed or shared
- **THEN** it supplies its own canonical path, descriptive title and page-relevant Open Graph content instead of inheriting the homepage canonical

### Requirement: Mobile About editorial hierarchy

Below 768px, About SHALL left-align the title and manifesto within consistent reading gutters. In the default content the first three statements SHALL be visually stronger than the long closing paragraph, without changing their wording or order. Story prose SHALL use a consistent readable body scale, clear numbered chapter headings and subordinate supporting labels; paragraph and quotation spacing SHALL distinguish content groups. Both pages SHALL preserve native semantic text, artwork, routes and desktop composition. Text SHALL wrap naturally without truncation or horizontal overflow at 320px and enlarged text sizes.

#### Scenario: Read the About invitation on a phone

- **WHEN** a visitor reads the default About at 375px width
- **THEN** all four paragraphs share a stable left edge, opening statements are distinct from the closing explanation, and the existing image pair and story link follow in source order

#### Scenario: Read story on a narrow screen

- **WHEN** a visitor reads the story at 320px or increases text size
- **THEN** body copy, supporting labels and headings retain a clear hierarchy without clipping or image overlap and all return links remain available

## ADDED Requirements

### Requirement: About Us editorial control

The authenticated admin SHALL support editing the About manifesto, image pair and CTA, story banner, creator, quotation, world, sketches, reflections, collection, artwork, credits and return labels. Sections MAY be hidden without losing content. Editors SHALL be able to add, remove and reorder sketches, looks and reflections, preview both layouts, compare against published content, load published content and restore defaults.

#### Scenario: Saving and publishing

- **WHEN** an editor saves a draft and reopens the editor
- **THEN** the draft is restored, and the public site still renders the last publication or original defaults
- **WHEN** the editor confirms publication
- **THEN** both pages use the same new revision, retaining existing styles, SEO, global navigation and the two return links

#### Scenario: Invalid edits and overlapping sessions

- **WHEN** an editor submits an unsafe link, missing image, hidden CTA destination, empty story, or stale version
- **THEN** the server rejects the change without overwriting either version

#### Scenario: Private uploads and audit

- **WHEN** an administrator uploads supported static artwork
- **THEN** unpublished uploads are available only to authenticated previews until published, and draft and publication writes are audited without copying the narrative into logs
