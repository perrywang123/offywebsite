## ADDED Requirements

### Requirement: Configurable hero designs

An administrator SHALL be able to opt a slide into custom design in the guarded homepage editor. A custom design SHALL support image-only, text over image, image above text, and side-by-side layouts. Heading and supporting text SHALL accept independent system font, size, weight, color, alignment and overlay positions. The operator SHALL be able to configure separate mobile artwork, layout, and typography and preview both modes. Mobile SHALL use desktop artwork when a mobile source has not been chosen, and render a side-by-side layout in stacked form. The optional CTA SHALL be hidden unless it is explicitly enabled with a label and a valid banner destination. The text, artwork and CTA SHALL use the existing whole-slide link and gesture handling. An administrator SHALL be able to move overlay text with a pointer and keyboard, duplicate a custom slide, and save and reuse responsive layout settings independently of its copy, images and link.

#### Scenario: Upgrade an existing homepage

- **WHEN** a published slide has no custom design
- **THEN** its image, copy, order, enabled state, layout and link render as previously published

#### Scenario: Preview and publish a responsive design

- **WHEN** an administrator previews a custom design and saves and publishes it
- **THEN** the corresponding mobile and desktop storefront render its copy, image choices, fit and positioning through the same layout rules
- **AND** uploaded mobile artwork becomes public only after successful publication

#### Scenario: Show an optional CTA

- **WHEN** the slide is in a text layout and an administrator enables a labelled button with a valid destination
- **THEN** the visible button uses the whole slide's destination and adds no nested link
- **AND** disabling the button or changing to image-only hides the button

#### Scenario: Reuse layout settings

- **WHEN** the operator applies a saved layout to a different slide
- **THEN** the target slide keeps its title, supporting copy, button setting, image sources and link

#### Scenario: Fit overlay text

- **WHEN** overlay text cannot fit the chosen composition or its layers would overlap
- **THEN** the copy flows in reading order below the image
