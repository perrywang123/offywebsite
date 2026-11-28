## MODIFIED Requirements

### Requirement: Desktop NEWS feature CTA proportions

At the desktop NEWS grid breakpoint of 1024px, the feature VIEW DETAILS capsule SHALL grow proportionally with its card up to 320px wide, use 52–64px height and 18–24px text, remain horizontally centered and clear of the photograph's Limited artwork. Below this breakpoint it SHALL retain the existing 40% width, 176px cap, 40–48px height and 12–16px text. At every viewport width the grid SHALL size and position all secondary capsules from the full card so equivalent cards have matching widths, heights, and bottom insets. Whole-card links SHALL remain available at every viewport width.

#### Scenario: Desktop feature at 1440px

- **WHEN** the viewport is 1440px wide and the NEWS grid renders
- **THEN** the feature capsule is at least 240px wide, larger than the previous 176px cap, centered and legible without covering the Limited artwork

#### Scenario: Compact mobile feature retained

- **WHEN** the NEWS grid renders on a 390px phone
- **THEN** the feature capsule keeps its previous approximately 143px width and 40px height, preserving its position and product link

#### Scenario: Compact grid with preview and standard cards

- **WHEN** the viewport is narrower than 1024px and equal-width secondary cards include both Coming Soon previews and standard cards
- **THEN** their capsules use 92% of the card width, at least 32px height, and the same bottom inset relative to the full card
- **AND** the Coming Soon captions and complete accessible card names remain available, including when a long title truncates visually

#### Scenario: Wide grid with preview and standard cards

- **WHEN** the viewport is at least 1024px wide and equal-width secondary cards include both Coming Soon previews and standard cards
- **THEN** their capsules use 92% of the card width and the same height and bottom inset relative to the full card
