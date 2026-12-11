## Gift claim

Reuse the gift gallery and purchase position with a single action. The gift detail shows the Shopify quantity requirement, the number of qualifying units in the bag, and the action appropriate to that state. Phones use the existing sticky gift action. Keep the OFFY palette, type and full-width rounded button.

## Shop and checkout

Map the existing Shopify discount IDs to their gift listings. Keep the tote's three-unit and one-use compatibility check. Use the current rule minimum for SWAN QUEEN and cap it at one per Offy order. The server uses matching paid and available products in the current market. The final Storefront cart must retain the expected quantities and confirm a zero line total for the SWAN QUEEN reward before a checkout redirect.

## Local verification

Run `OFFY_TEST_GIFTS=true pnpm kol:integration` to start the isolated storefront with the reward, one qualifying item and a non-qualifying item. The gift page is at `http://127.0.0.1:3941/products/swan-princess`. The preview exercises the production PDP, bag and checkout API paths with a simulated Shopify connection.
