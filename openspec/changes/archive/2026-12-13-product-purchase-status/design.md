## State and behavior

| Shopify status                                       | Product displays                                                                                                                      | Purchase and bag                                                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `restocking` or `redstocking`, currently purchasable | Warm Restocking label followed by the estimated ship date. Without a valid date, purchase and bag views say shipping may take longer. | Existing quantity and checkout rules apply.                                                                                                                 |
| `on hold`                                            | Neutral On hold label. The gallery, information and product links remain accessible.                                                  | The detail purchase area displays a status notice. A saved line stays visible with removal available. Checkout explains that the held line must be removed. |
| Absent or unrecognized                               | Normal Shopify availability and preview presentation.                                                                                 | Existing purchase rules apply.                                                                                                                              |

The normalized state travels with live product facts. Hold overrides preview and inventory state. Restocking respects existing availability. A Shopify `date` is a calendar date, displayed consistently across visitor time zones. The server makes the final purchase decision before creating a Shopify cart.

## Layout

Catalog and related-product cards place status below the existing caption. The homepage roster uses the compact treatment beneath each affected product name. Product-linked editorial cards use a short caption above the image, matching the existing preview placement. Product-linked hero banners can show a compact caption on a light corner surface. Links, photos and card geometry follow the current design.

The desktop detail page uses the existing action area. The mobile detail page uses the existing sticky bar and safe-area spacing. The hold notice takes the place of the actions. The bag and drawer show status directly below the affected product's price. Copy, contrast, wrapping, and the removal control convey the state at narrow widths.
