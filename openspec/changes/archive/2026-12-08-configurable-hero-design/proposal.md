## Why

Offy's homepage operators need to compose live banner text and preview different desktop and mobile treatments inside the existing homepage editor.

## What Changes

- Add opt-in banner design controls for typography, placement, mobile artwork, image fit, and four layouts.
- Add drag positioning, duplication, and reusable layouts to the editor.
- Use the same banner renderer in the preview and storefront. An optional CTA uses the banner's configured destination and is hidden by default.
- Preserve existing published homepage records and render their original appearance on upgrade.

## Capabilities

### Modified Capabilities

- `brand-site`: Administrator-managed homepage content and hero carousel.

## Impact

- Homepage editor and hero rendering, homepage JSON validation, and the existing image publishing transaction.
- Existing site and admin containers use the same shared database. Roll out the storefront reader before the editor. No database migration is required.
