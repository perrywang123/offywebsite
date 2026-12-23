# Brand Site Specification

## Purpose

Record the implemented is.offy brand storefront as of 2026-10-31. Historical PSD measurements and superseded behavior remain in change history. The approved Shopify unavailable-state design is implemented and included in this baseline.

## Requirements

### Requirement: Public language and URL handling

The routed locale set SHALL contain only en with as-needed prefixing. Public default-language URLs SHALL be unprefixed. The zh dictionary and source branches may remain, but no language switch SHALL be rendered in the current Header/MobileNav. Public canonical paths SHALL use publicPath().

#### Scenario: Historical language links

- **WHEN** /zh or /zh/* is requested
- **THEN** middleware issues 308 to the unprefixed path preserving query parameters; next-intl separately redirects /en/* with 307

### Requirement: Homepage renders brand content

The homepage SHALL render the enabled Hero → NEWS → Shop by Category (FEATURED, separate applicable REGIONAL EXCLUSIVE, then All Products circular thumbnails) → bag-charm teaser → collaboration → newsletter → upcoming IPs. The All Products roster SHALL enumerate the verified current-market non-merch catalog, independently of the six-item recommendation limit. Each roster entry SHALL consist only of its circular thumbnail and product name, linked to the product detail. Each roster thumbnail SHALL use the current Shopify product photo whenever available, including for upcoming products. The removed homepage Marquee SHALL NOT render; the shared Header promo bar SHALL display the enabled announcements. Collaboration SHALL link to /policies/contact, and active copy SHALL not use the retired playcoretoys.com contact. The original three series memberships, routes and ordering SHALL remain independent of homepage curation.

#### Scenario: Product and brand sections

- **WHEN** the homepage loads normally
- **THEN** the stated sections render in order, with the All Products thumbnail roster after regionals and no replacement three-series link strip or homepage Marquee

#### Scenario: Independent roster availability

- **WHEN** recommendations are unavailable but the current-market full catalog is verified
- **THEN** the All Products roster remains available; if its own read fails it is withheld without fabricated or stale products

#### Scenario: Incoming product has a published photo

- **WHEN** the verified catalog contains an upcoming product with a Shopify photo
- **THEN** its roster entry shows that photo in the existing circular thumbnail and links to the public product preview
- **AND** an upcoming product whose Shopify photo is absent retains the question-mark placeholder

#### Scenario: A roster product has a purchase status

- **WHEN** an entry represents a restocking, held, unavailable or upcoming product
- **THEN** the roster uses the same thumbnail and name layout and provides its detail link without additional purchase copy

### Requirement: Header behavior

The Header SHALL be sticky with a solid light navigation background and black text, with enabled announcement copy above it, rotating when more than one message is enabled. Desktop navigation appears from 768px; mobile navigation opens below that breakpoint. Below 768px the white toolbar SHALL be a single compact row with a logo, country-code control, icon-only bag with count and menu; bag and menu hit areas SHALL remain at least 44px. The mobile drawer SHALL retain the four primary links and Shopify-supplied series links, display series without surrounding or per-row borders, and include only FAQ and Contact Us in Help & Support. The Shipping & returns policy-index link SHALL NOT appear in the mobile drawer. The drawer country control, footer and existing policy pages SHALL remain available. Desktop bag presentation SHALL retain its text capsule. ResizeObserver SHALL publish actual header height to --header-h for sticky category offsets.

#### Scenario: Promo wraps

- **WHEN** a promo message changes header height
- **THEN** the published height follows the element and category tabs remain offset beneath it

#### Scenario: Mobile actions and help

- **WHEN** a mobile shopper opens the bag, country selector or menu
- **THEN** the existing actions still work, and a help or navigation link closes the menu before opening its existing site destination

#### Scenario: Two sidebar help entries

- **WHEN** the mobile sidebar opens
- **THEN** Help & Support shows FAQ linking to /faq and Contact Us linking to /policies/contact, without Shipping & returns or a sidebar link to /policies

### Requirement: Hero carousel with landing links

The Hero SHALL render every enabled slide in the published list's order. With no enabled slides the hero section SHALL be omitted. With exactly one enabled slide the hero SHALL render as a static linked or unlinked banner without indicators or autoplay. Default photography, copy and destinations SHALL match the original carousel. Replacements SHALL support complete banner artwork with alternative text. The Hero SHALL retain shared content-driven stable height and bottom indicators when multiple slides are enabled. Detail CTA and arrow render flags SHALL remain disabled. A manual pause control SHALL NOT be added without a separate approved change. Horizontal touch and mouse/pen drags SHALL move adjacent slides with the contact, without cross-fading or replacing the image at release. Release SHALL settle to the next/previous slide or back to the current slide using distance and recent velocity. Predominantly vertical gestures SHALL remain page scrolling; multi-touch/pointer cancellation SHALL abandon navigation and release autoplay. A drag SHALL NOT activate the full-slide link, including when dragged away and returned. Normal taps and keyboard activation SHALL retain navigation. Manual movement at either end SHALL have a bounded response without skipping through the gallery. Autoplay SHALL pause during interaction, restart after release and remain disabled for reduced motion. Reduced motion SHALL avoid animated settling while preserving manual selection.

#### Scenario: Follow the finger and settle

- **WHEN** a user drags horizontally between two home slides
- **THEN** the current and adjacent content move continuously in the same direction, and release finishes the movement without a fade/swap jump

#### Scenario: Scroll, cancel and tap

- **WHEN** a vertical gesture, multi-touch or cancellation occurs
- **THEN** it does not advance a slide or activate its link; a separate normal tap still activates the intended link

#### Scenario: Original layout retained

- **WHEN** the five screens render at phone or desktop widths and text wraps
- **THEN** the common height remains stable and copy stays clear of photography and indicators

#### Scenario: Interaction

- **WHEN** a shopper drags with mouse/pen or swipes with touch
- **THEN** the carousel follows horizontal contact and smoothly settles with click protection and vertical-intent arbitration

#### Scenario: Auto-advance and reduced motion

- **WHEN** the carousel is idle without reduced motion
- **THEN** it advances every five seconds; gestures pause/restart the timer, and reduced motion disables autoplay and animated settling

#### Scenario: Complete banner artwork with pagination

- **WHEN** at least two configured hero slides are enabled and a slide uses complete replacement artwork
- **THEN** the artwork is proportionally contained and the indicators remain below its image frame with a reserved hit area
- **AND** a single enabled slide has no indicator area

#### Scenario: More than five enabled slides

- **WHEN** the published list contains more than five enabled slides
- **THEN** every slide is selectable by its indicator and the indicators stay within the homepage width, wrapping as needed with at least 44px hit targets
- **AND** the full slide link and horizontal gestures continue to work

### Requirement: News module

NEWS SHALL show The Latest from OFFY without News· or the retired NEW ARRIVALS badge. The feature and all four secondary cards SHALL use the published images and destinations in their configured order. The Browse All Series destination SHALL use published homepage settings. By default the feature uses the owner-provided `news-swan-queen.jpg` photograph and links to `swan-princess`; the secondary cards use `news-04.jpg`, `news-03.jpg`, `news-08.jpg` and `news-02.jpg` in that order. The homepage feature SHALL omit the visible ROMANTICIZING EVERYDAY LIFE headline while retaining a horizontally centered, compact VIEW DETAILS capsule placed clear of the photograph's Limited 60 artwork. Feature alternative text SHALL prefer the configuration, then the Shopify product name if present, then the section title. Editorial cards SHALL render regardless of Shopify availability, missing products, or a catalog read failure. The editor SHALL ask operators to open the destinations and check that they are accessible before publishing. Product prices, inventory, product-detail media and checkout SHALL remain Shopify-authoritative.

#### Scenario: News links

- **WHEN** a card is activated
- **THEN** it opens the configured destination and the browse-all link stays outside the grid

#### Scenario: Curated editorial images

- **WHEN** Shopify primary images change or are absent
- **THEN** NEWS displays the five configured editorial photographs in the existing layout

#### Scenario: Swan Queen feature without headline

- **WHEN** the default homepage feature is configured and its product name is available
- **THEN** its provided SWAN QUEEN photograph and VIEW DETAILS link open `/products/swan-princess`, the old headline is absent, and the image alternative text identifies the product

#### Scenario: Feature binding unavailable

- **WHEN** the feature, ACE, or another linked product is missing or unavailable in the visitor's market, or the catalog cannot be read
- **THEN** the configured feature and all four secondary cards remain visible with their configured links
- **AND** Shopify product listings and checkout continue to use the live catalog

#### Scenario: Compact centered feature CTA

- **WHEN** the NEWS feature renders on narrow and desktop screens
- **THEN** VIEW DETAILS is horizontally centered within its card, remains legible, avoids the Limited 60 artwork, and retains the whole-card product link

### Requirement: Homepage visual sections

NEWS SHALL use #efefef, category/upcoming sections #f7f7f9. Removed full-size background texture images SHALL NOT be reintroduced. Upcoming Releases SHALL lead to /bag-charm; collaboration, newsletter and future IP cards SHALL keep their existing current arrangement.

#### Scenario: Upcoming IP cards

- **WHEN** the future-IP section renders
- **THEN** it shows Miss Kitty and Butterfly Sprite with illustrations, IN DEVELOPMENT labels and taglines, without the retired PSYCHE or COMING SOON placeholders

### Requirement: Regional-exclusive presentation

Regionals SHALL be inferred only after all configured probe countries return complete successful Storefront rosters, with at least two countries and the visitor inside the probe scope. Probe scope and target whitelist remain independent. Failed probes SHALL hide uncertain inferences. Merch SHALL be excluded from the homepage; regional display prices SHALL reuse the verified visitor-market catalog.

#### Scenario: Non-target visitor

- **WHEN** the visitor is outside the target whitelist or any required probe fails
- **THEN** no regional-exclusive section is rendered

### Requirement: Series and catalog presentation

Catalog and series pages SHALL render current Shopify names and product facts with sticky category navigation when those data are available. The site SHALL register explicit route-to-collection mappings. The existing overview cards SHALL retain their whole-series editorial photos. The `limited-christmas-edition` series SHALL use the Shopify collection title and current cover in the standard responsive series card and detail hero regardless of the source image ratio. Local series titles SHALL NOT replace failed or removed Shopify collections. Unavailable data SHALL show the approved recovery presentation.

#### Scenario: Series identity

- **WHEN** outdoor-sporty or playful-life successfully renders
- **THEN** its image shows the streetwear/sport or dress-up group respectively, with the Shopify collection title

#### Scenario: Seasonal series is published in Shopify

- **WHEN** Shopify returns the registered `limited-christmas-edition` collection
- **THEN** its current title and series link appear in the desktop Shop menu, mobile navigation, footer, series overview, catalog category tabs and sitemap
- **AND** its overview card and detail hero use the current Shopify collection cover with the same responsive sizing, image fit, title overlay, series number and product count as the original series
- **AND** the series page lists the current Shopify products, with available product previews linked to their canonical detail routes
- **AND** existing homepage banner configuration and Featured selection remain unchanged

#### Scenario: Seasonal series is withdrawn

- **WHEN** Shopify confirms the seasonal collection is absent
- **THEN** its navigation and overview entries are omitted, its direct route is not found and the remaining catalog can still render

### Requirement: Bag charm teaser detail page

/bag-charm SHALL show the two-line title, two hero images and six coded teaser images. View controls SHALL open an in-page quick view, not navigate to the catalog. Hover-capable devices SHALL open after 1s, pointer departure SHALL close temporary preview after a grace period, and clicking SHALL pin it until explicit dismissal. The overlay SHALL use a body Portal and scroll lock.

#### Scenario: Explicit dismissal

- **WHEN** the user presses Escape, close or the backdrop
- **THEN** the quick view closes and page scroll is restored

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

### Requirement: Footer policy entry points

The footer SHALL provide Menu, Collections and Help & Support. Help & Support SHALL show FAQ and CONTACT US, then a separated weaker LEGAL & POLICIES link to /policies. Four written policies SHALL be listed inside that index; contact remains a direct entry. The brand blurb SHALL keep its explicit line break. Footer uses two columns at md and four at lg.

#### Scenario: Policy navigation

- **WHEN** the footer is rendered
- **THEN** it links to /faq, /policies/contact and /policies without language prefixes, not the retired five-flat-policy-link arrangement

### Requirement: Responsive design contract

Layouts SHALL reuse the current theme, container-site, section-y, tap-target, hscroll and safe-area classes. The PDP mobile purchase bar SHALL be sticky, never fixed inside the transformed page template. Small-screen layouts SHALL be checked at 320/375px; source-rule tests alone SHALL NOT be treated as geometry verification. The root viewport SHALL include viewportFit cover.

#### Scenario: Mobile PDP baseline

- **WHEN** the PDP renders at 375×812
- **THEN** its purchase action remains at the viewport bottom and the page does not scroll horizontally

### Requirement: Motion and overlays

Entrance/reveal animations SHALL honor reduced motion. The cart drawer and teaser quick view SHALL use the shared scroll lock and restore prior inline overflow. MobileNav currently closes by link/backdrop/Escape but does not yet share all cart focus/scroll behavior; full modal compliance is not claimed.

#### Scenario: Reduced motion content

- **WHEN** reduced motion is active
- **THEN** entrance content is immediately visible and the relevant theme animations are disabled

### Requirement: SEO metadata

Core pages SHALL have their own canonical/title/description. Home SHALL have a visually hidden semantic H1. Product/Offer and breadcrumbs SHALL use the rendered market product; Organization/WebSite SHALL appear once per page and FAQPage on FAQ. JsonLd SHALL escape < before embedding. Sitemap SHALL derive routed languages, current catalog/series and policy handles; robots SHALL disallow API/cart/checkout. Shopify seo.title/description are not yet read.

#### Scenario: Market product structured data

- **WHEN** a product page renders GBP or HKD
- **THEN** its Offer priceCurrency and amount match that page's displayed product rather than a hardcoded USD value

### Requirement: Health endpoint

/api/health SHALL return status ok with timestamp and configuration-presence diagnostics. It SHALL NOT make a Shopify request or imply valid credentials, a healthy database or a successful checkout.

#### Scenario: Liveness check

- **WHEN** the container health check calls the endpoint
- **THEN** HTTP 200 confirms that the handler is alive, independent of Shopify reachability

### Requirement: Brand-preserving commerce outage presentation

The storefront SHALL retain independently available brand content and its navigation when Shopify commercial data fails. Product-specific editorial cards and product modules SHALL not present unverified commercial content. The homepage SHALL consolidate affected commerce modules into one clear local unavailable presentation. Healthy independently loaded modules SHALL remain visible.

#### Scenario: Homepage commerce outage

- **WHEN** Shopify product data is unavailable
- **THEN** the brand hero, story and support remain reachable, while affected product sections are replaced by a retry presentation

### Requirement: Outage indexing protection

Unavailable commerce HTML SHALL be excluded from indexing and SHALL emit no Product Offer or fabricated product count. Confirmed product absence SHALL retain its separate not-found behavior. Sitemap generation SHALL never substitute the local catalog after upstream failure or publish a failed partial product enumeration as complete.

#### Scenario: Detail outage has no false product offer

- **WHEN** a detail unavailable state is rendered
- **THEN** it carries noindex and no Product/Offer JSON-LD

### Requirement: Shared shipping announcement

The default shared Header shipping promotion SHALL read `OFFY GOES GLOBAL · WORLDWIDE SHIPPING FROM $15 USD` for all visitor markets. It SHALL replace the previous flat-rate country-list message while preserving the separate gift promotion, existing rotation, black background, white text and responsive wrapping.

#### Scenario: Shipping announcement is displayed

- **WHEN** the Header rotation displays its default shipping promotion on any public page
- **THEN** the approved FROM wording is shown without the former country list or MORE REGIONS COMING SOON claim

### Requirement: Shopify-curated homepage selection

The homepage SHALL prefer the Shopify collection `featured` in its merchant-defined collection order and current visitor market. It SHALL show at most six distinct available non-merch products belonging to the existing three series, excluding all verified current-market regional identities. It SHALL NOT re-sort curated candidates by creation time. A successfully empty or fully excluded collection SHALL remain an empty recommendation state. If the curated collection is missing or cannot be read, the homepage SHALL use the original two-newest-created-per-series live Shopify selection, excluding regionals before applying each series limit. A fallback read failure SHALL retain the commerce unavailable presentation without local product facts.

#### Scenario: Curated ordering and substitutions

- **WHEN** the merchant orders available, unavailable, repeated and regional candidates in featured
- **THEN** the homepage preserves the relative order of eligible unique candidates, continuing within that collection up to six without changing original series pages

#### Scenario: Collection not configured yet

- **WHEN** featured is absent or its read fails but the existing series and regional classification succeed
- **THEN** FEATURED uses current Shopify creation times, two per series, with regional identities excluded before taking limits

#### Scenario: Genuine empty curation

- **WHEN** featured is read successfully but has no eligible products
- **THEN** the homepage shows a deliberate empty state and catalog navigation without silently replacing the merchant selection

### Requirement: Separate and bounded homepage presentation

Main looks and regional cards SHALL have disjoint product identities. Regional cards SHALL appear only for the applicable destination, with no single-country claim inferred from multiple-country visibility. Incomplete required visibility probes SHALL make homepage recommendations unavailable, not imply absence of regionals. Both sections SHALL retain the original shared ProductCard photography (4:5 cover media), visible names/market prices, regional badge, container-site width, desktop three-column/mobile two-column grid and original spacing. The main title SHALL read FEATURED for both curated and time-based selection. REGIONAL EXCLUSIVE SHALL align above its grid and use the same heading size, weight and level as FEATURED, without a compact sidebar layout. All Products SHALL retain circular current-market thumbnails and accessible product links. Empty/error behavior SHALL preserve independently verified editorial content and roster. Original series pages and checkout SHALL remain unchanged.

#### Scenario: Regional classification fails

- **WHEN** a required country visibility read is incomplete
- **THEN** recommendations are withheld with retry presentation rather than allowing an unclassified exclusive into the main recommendation grid

#### Scenario: Original visual style and fixed section labels

- **WHEN** curated or fallback recommendations render
- **THEN** FEATURED and REGIONAL EXCLUSIVE share heading typography, photography uses the original product-card grid, and All Products displays the verified non-merch catalog without a six-item limit

#### Scenario: Responsive product comparison

- **WHEN** the module is viewed at 320/375px, 768px, 1440px or a wide desktop
- **THEN** names, market prices, circular thumbnails and navigation remain readable without page horizontal overflow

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

### Requirement: Responsive brand slide clear space

The homepage brand slide SHALL retain its approved logo, English copy and full seven-character photographic row when it uses the original photograph. Brand copy SHALL be larger and readable on narrow screens, with a distinct primary and secondary line. Text and photography SHALL occupy non-overlapping normal-flow regions. Wrapped or enlarged text SHALL expand the layout instead of covering the photographed characters. The carousel frame SHALL accommodate its contents without jumping between slides, and the other four slots SHALL preserve their existing photographic proportions and copy by default.

#### Scenario: Mobile text expands

- **WHEN** the brand slide is viewed at 320px width or the text is enlarged to 200%
- **THEN** the full copy and all seven OFFYs remain visible without overlap or horizontal overflow

#### Scenario: Desktop proportion

- **WHEN** desktop content fits the original banner proportion
- **THEN** the brand slide retains that overall proportion with larger primary copy and a subordinate tagline

#### Scenario: Carousel changes slides

- **WHEN** a shopper changes between enabled slides
- **THEN** the frame height remains stable and existing swipe, link and indicator interactions remain available

### Requirement: Unclipped promo and series copy

Promo and series slides SHALL retain their original English copy by default and show their complete photographed subjects. The promo SHALL allow its existing two semantic title segments to wrap onto additional lines without clipping. Mobile series subtitles SHALL remain readable, and all text SHALL occupy normal-flow space separate from photography. Each layout SHALL reserve space for the shared indicators. Enlarged text SHALL increase the common frame height rather than cover subjects or indicators.

#### Scenario: Promo title wraps further

- **WHEN** the text size or font metrics make GET A FREE BIG TOTE wrap to an additional line
- **THEN** TOTE remains completely visible and the photo, text and indicators do not overlap

#### Scenario: Mobile series readability

- **WHEN** a shopper views the Princess, Streetwear or Dress-up slide on a narrow screen
- **THEN** the existing left-aligned primary title and subtitle remain complete, with mobile subtitles at least 12px in the default style

### Requirement: Brand favicon proportions

The storefront SHALL serve an OFFY favicon on a square canvas. The existing brand logo SHALL retain its original aspect ratio and be centered with clear space, without stretching or cropping. The icon SHALL be readable on a white canvas and available as a browser-compatible PNG. The scaffold favicon SHALL no longer be advertised.

#### Scenario: Browser icon rendering

- **WHEN** a browser requests the site icon
- **THEN** it receives a square PNG containing the original OFFY mark with its original proportions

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

### Requirement: Swipeable product media

The product gallery SHALL allow horizontal touch swipes and primary-pointer drags through the current product's Shopify-supplied images, settling smoothly and keeping thumbnails/current-image status synchronized. It SHALL preserve the current object-contain image presentation, responsive aspect ratio and existing thumbnail controls. A short abandoned drag SHALL return to the current image. First/last images SHALL have bounded non-wrapping behavior. Vertical scrolling and native pinch zoom SHALL remain available. Canceled or multi-touch gestures SHALL NOT choose a new image. Keyboard controls SHALL offer previous/next selection without intercepting keys from unrelated controls. Single-image and empty galleries SHALL remain safe. A changed image set SHALL reset selection and in-progress interaction without showing the previous product's images.

#### Scenario: Swipe and use thumbnails

- **WHEN** a user swipes to another product image and then chooses a thumbnail
- **THEN** both the main image and selected thumbnail follow the same selection

#### Scenario: Boundaries and interruption

- **WHEN** the user drags beyond an endpoint, cancels the gesture, changes products or uses multiple contacts
- **THEN** no out-of-range image, accidental navigation or stuck dragging state occurs

#### Scenario: Accessible and reduced motion

- **WHEN** a keyboard user changes images or the system requests reduced motion
- **THEN** selection remains operable, only active content is exposed, and settling does not require animation

### Requirement: Touch event ownership for media rails

Home and product media rails SHALL retain a touch-owned gesture until that touch stream ends or is explicitly canceled. A compatibility Pointer Event, including release of implicit touch pointer capture, SHALL NOT cancel or settle a touch-owned gesture. Mouse/pen release and capture-loss handling SHALL affect only the owning pointer. A completed horizontal touch exceeding the distance threshold or meeting the recent-velocity threshold SHALL select exactly one adjacent image and settle to its complete viewport boundary. Short gestures and canceled interactions SHALL return to the original complete viewport boundary. Repeated swipes SHALL remain operable, and vertical scrolling and native multi-touch behavior SHALL remain available.

#### Scenario: Touch release also loses implicit pointer capture

- **WHEN** a horizontal touch gesture receives pointerup/lostpointercapture compatibility events before touchend
- **THEN** touchend still computes its destination and the rail settles exactly on the adjacent image, without sticking between images or returning due to the unrelated pointer capture notification

#### Scenario: Pointer ownership and real cancellation

- **WHEN** another pointer loses capture, or the actual touch stream is canceled
- **THEN** the unrelated pointer cannot cancel the active gesture, while a real touch cancellation returns to the original image and releases the interaction state

### Requirement: Administrator-managed homepage content

The guarded Offy admin SHALL expose 首页配置 in both accounting modes. The editor SHALL load the current published version or the current brand defaults. It SHALL add and delete hero slides, configure each hero slide's image and optional destination, and enable or disable individual hero slides and announcements. Added slides SHALL append to the draft, and removing a slide SHALL retain the remaining order. List changes SHALL take effect on publish, including empty lists. The editor SHALL configure image and destination per Latest slot and edit announcement text and the original promotion slide's copy. Links SHALL be storefront paths or HTTPS URLs. Uploaded raster images SHALL be previewable by the editor and persisted in the shared database. Authorized publishing SHALL atomically update the version and make its uploaded images publicly readable, rejecting stale edits. Published content SHALL be read by subsequent storefront requests. The settings apply to storefront presentation.

#### Scenario: First use

- **WHEN** an administrator opens the editor before any publish
- **THEN** the existing five hero images and destinations, two announcement messages and five Latest images and destinations are prefilled

#### Scenario: Save updates

- **WHEN** an administrator uploads a banner, changes its destination and publishes
- **THEN** the next storefront request uses the replacement image and destination, and the settings survive reloads

#### Scenario: Preserve other changes and prior version

- **WHEN** a second session tries to publish a stale version or submits invalid settings
- **THEN** publishing is rejected and the current storefront version remains intact

#### Scenario: Merchant access

- **WHEN** a visitor requests the guarded editor or tries to write settings without the existing administrator session and mutation checks
- **THEN** the request cannot read private editor state, upload media or publish configuration

#### Scenario: Latest feature preview

- **WHEN** an administrator previews the same feature image at mobile and desktop widths
- **THEN** the thumbnail follows the 3:4 mobile crop and approximates the taller desktop two-row crop
- **AND** it uses the storefront focal position for the original SWAN QUEEN feature image

#### Scenario: Load a previously published configuration

- **WHEN** a stored homepage configuration uses the original five positional entries
- **THEN** the editor and storefront retain their images, destinations, display switches, original layouts, and copy

#### Scenario: Remove an earlier slide and add a new one

- **WHEN** the administrator removes a slide preceding a preset and adds an image with a destination and alternative text
- **THEN** the remaining preset keeps its original layout and restore-image action
- **AND** the new image is appended and published with its own content and destination

### Requirement: Configure Coming Soon cards

Operators SHALL be able to enable Coming Soon for the feature or any secondary card in the existing Latest editor. A preview SHALL link to a Shopify product on the same storefront and use the configured image. When an operator first publishes a preview for a destination, the editor SHALL require the product to be readable through the Storefront API and have `custom.coming_soon` enabled. The storefront SHALL read the current `custom.release_date` value without storing a copy in home configuration. Previously saved cards SHALL continue to work without this option.

#### Scenario: Upcoming card

- **WHEN** Coming Soon is enabled for a card and Shopify confirms its product is still awaiting release in the visitor's market
- **THEN** the card shows Coming Soon, the known Shopify release date in America/New_York and time remaining, or an unannounced or waiting state
- **AND** the whole card links to the ordinary product details path

#### Scenario: Released card and ordinary cards

- **WHEN** the product has released, the card has no preview enabled, or the preview cannot be verified in the visitor's market
- **THEN** the configured image and link remain in the existing grid without an unverified countdown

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

### Requirement: Consistent public shipping guidance

The storefront SHALL make the confirmed US 10–20 business day transit estimate after dispatch clear on the shipping policy page. Any correction SHALL be scoped to the known contradictory example and obsolete processing promises in sections 2.1 and 7.4 and preserve sanitization, unavailable behavior and the other policies.

#### Scenario: The underlying shipping policy changes

- **WHEN** the known incorrect US example is no longer present
- **THEN** future Shopify policy content is not rewritten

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
