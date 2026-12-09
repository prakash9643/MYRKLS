# MYRKLS Shopify Liquid Migration Audit

## Status

Migration work is in an isolated `myrkls-shopify-theme/` directory. The React/Vite storefront and custom Shopify Admin app remain unchanged. No Shopify theme was uploaded or published.

## Repository findings

- The storefront is Vite/React 18/TypeScript with Tailwind, Framer Motion, Lenis, and Shopify Storefront API integrations.
- Existing route mapping preserves `/`, `/collections/:handle`, `/products/:handle`, `/search`, `/account`, `/checkout`, `/our-science`, `/about-us`, `/contact-us`, `/terms`, `/privacy-policy`, `/shipping-policy`, and `/returns-refunds`.
- The homepage is assembled from fixed React sections: hero, product grid, science, featured innovation, global science network, featured protection, FAQ, reviews, and footer.
- Existing account, cart, checkout, and product logic must be replaced by Shopify-native resources and Liquid/AJAX behavior in the theme. No custom payment or checkout simulation will be retained.
- Public media inventory contains 315 files, including 312 image/font/video assets totaling 136,166,220 bytes.
- The Shopify theme package retains 8 asset files totaling 12,249 bytes. Its copied image/video assets were not referenced by theme Liquid, JSON, CSS, or JavaScript, so those copies were removed; the original `public/` assets remain untouched.
- A Git repository is not present in this workspace, so the requested `shopify-liquid-migration` branch cannot be created or verified.
- Shopify CLI 5.0.2 is available. `theme-check` is available through `shopify theme check`; standalone `theme-check` is not on PATH.
- An app identity and app URL are present in `apps/shopify-admin/shopify.app.toml`, but theme Storefront/Admin credentials and an authenticated Shopify CLI store context were not verified.

## Migration preservation checklist

| Surface | Existing implementation | Liquid target |
|---|---|---|
| Header | Sticky desktop/mobile header, mega-shop menu, search, account, cart | `header.liquid` with Shopify menus and native account/cart/search |
| Hero | Animated image carousel with desktop/mobile media | `hero-banner.liquid` blocks and theme assets |
| Homepage | Nine fixed editorial sections | JSON template with reorderable editable sections |
| Science | Interactive pillar cards and molecule media | Native rich-text/image/blocks section |
| Innovation | Product feature and hardcoded product presentation | Shopify product-linked section |
| Protection | Sunscreen editorial/spec block | Shopify product-linked/image-text section |
| FAQ | First-open accordion | Native blocks with accessible vanilla JavaScript |
| Reviews | Carousel of customer-style cards | Editable blocks; do not claim unverifiable reviews as Shopify-verified |
| Footer | Large branded footer, navigation, legal links, social and newsletter | Native menu and settings-backed footer |
| Product detail | Shopify-aware and fallback React PDP | `main-product.liquid`, Shopify variants/options, native recommendations |
| Catalog | Live collections/search/pagination | Shopify collection/search templates and native sorting/pagination |
| Cart | Shopify Cart API drawer | Native cart drawer/page with `/cart.js`, `/cart/change.js`, and `/cart/add.js` |
| Checkout | Validated Shopify checkout handoff | Shopify native checkout |
| Account | Shopify Customer Account integration | Shopify-native account/customer routes |
| SEO | React metadata and sitemap | Shopify Liquid canonical/title/structured data/meta-tags |

## Current blocker

No live store session or Theme API credentials were available for upload, Theme Check against live JSON, real catalog testing, or Theme Editor validation. The theme can be authored locally and checked; no live theme or store data will be claimed.

## Phase checklist

- [x] Phase 1: audit and migration checklist
- [x] Phase 2: theme architecture
- [x] Phase 3: layout, CSS, fonts, assets
- [x] Phase 4: homepage and reusable sections
- [x] Phase 5: product and collection templates
- [x] Phase 6: cart, search, checkout
- [x] Phase 7: remaining pages
- [x] Phase 8: Theme Editor settings and dynamic content
- [x] Phase 9: SEO, performance, accessibility, responsive optimization
- [ ] Phase 10: local validation and unpublished-theme preparation
