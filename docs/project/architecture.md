# Architecture

> Engineering blueprint. Routing, data layer, component patterns, and caching.

---

## Routing

The site uses the Next.js App Router under `app/(site)/`.

| Route                 | File                                  |
| --------------------- | ------------------------------------- |
| `/`                   | `app/(site)/page.tsx`                 |
| `/about`              | `app/(site)/about/page.tsx` (current, live). Approved future canonical route: `/our-story`, with a permanent redirect from `/about`; not yet implemented. `aboutPage` document type kept |
| `/collections`        | `app/(site)/collections/page.tsx`     |
| `/collections/[slug]` | `app/(site)/collections/[slug]/page.tsx` |
| `/products/[slug]`    | `app/(site)/products/[slug]/page.tsx` |
| `/contact`            | `app/(site)/contact/page.tsx` (Stores & Contact; store sections anchored at `#store-<slug>` once stores are the locations source) |

The `(site)` route group applies shared layout without affecting the URL.

The Sanity Studio is mounted at `/studio` under `app/studio/`.

---

## Data Layer

All CMS data flows through named query functions in `lib/sanity/queries.ts`.

### Rules

- Routes and layouts call named query functions directly.
- Section components receive data via props from their parent route or layout.
- Never call `sanityFetch` or the Sanity client directly from components or routes.
- Query functions are wrapped with React `cache()` for per-request deduplication.

### Types

Types in `lib/sanity/types.ts` reflect **query output shapes**, not raw Sanity document types.

- Images are resolved to `{ url, alt, caption }`
- Slugs are unwrapped to plain `string`
- References are dereferenced inline

Never import types from `sanity` or `@sanity/types` in the UI layer.

---

## Component Patterns

### Sections

- One section component corresponds to one CMS section slot.
- Accept a single typed prop from the data layer.
- Never fetch data inside a section.
- Each section renders its own container (`mx-auto max-w-7xl px-4 md:px-8`) unless intentionally full-bleed.
- Sections do not depend on other sections.

### Naming

- Section components: `<Name>Section` (e.g. `HeroSection`, `ProcessSection`)
- Card components: `<Name>Card` (e.g. `ProductCard`, `CollectionCard`)
- Renderer/display components: `<Name>Renderer` or `<Name>Display`

### Server vs Client

- All components are React Server Components by default.
- Only add `use client` when interactivity or browser APIs are genuinely required.
- Keep client islands small and leaf-level.

---

## Caching

`sanityFetch` in `lib/sanity/client.ts` caches every CMS response for
`CMS_REVALIDATE_SECONDS` (60s) via `next: { revalidate, tags }`, which `@sanity/client`
forwards to `fetch`. Static CMS routes therefore build as ISR (`Revalidate 1m`) and
dynamic routes reuse the data cache. Verified at runtime: HIT → STALE after 60s →
regenerated → HIT. Tags are kept for a future `revalidateTag` webhook.

Query functions use React `cache()` to deduplicate calls within a single render pass.

On-demand revalidation via `revalidateTag` webhooks is planned but not yet implemented.

---

## Metadata

Metadata generation stays in the route that owns the content. Do not centralize
page-specific metadata logic in shared UI components.

Shared metadata utilities in `lib/` are allowed for normalization and fallback assembly,
as long as each route keeps its own `generateMetadata()` and declares its route-specific
fallback inputs locally.

The shared utility lives at `lib/seo/buildMetadata.ts`.

### Fallback order

- **Title:** page seo → page-specific content title (dynamic pages only) → site defaultSeo → siteTitle
- **Description:** page seo → route fallback → site defaultSeo
- **OG Image:** page seo → route fallback (hero image, first product image)
- Empty or whitespace-only strings are treated as missing at every step.

---

## Links

- Always use `SmartLink` for CMS-sourced links. Site navigation uses `NavLink`, a small
  client wrapper around `SmartLink` that reads `usePathname()`: an exact match gets
  `aria-current="page"`; a descendant route (e.g. `/collections/x`) gets only the visual
  active state (`data-active="section"`).
- The `link` object has three types: **Internal page** (document reference), **Site page**
  (a fixed route key from `SITE_PAGES` in `lib/links/sitePages.ts`) and **External URL**.
  Site pages resolve without any document existing, so `/collections` is linkable before
  the `collectionsPage` singleton is published. `SITE_PAGES` feeds the Studio options,
  the `SanitySitePage` type and the resolver. Portable Text link marks keep only
  internal/external.
- `resolveLink.ts` maps document types to route paths via `ROUTE_MAP`.
- External URLs are sanitized via `getSafeHref` (allowlist: `http:`, `https:`, `mailto:`, `tel:`).

---

## Stores and business contact (PR 3)

**Store documents** (`store`, Studio "Địa điểm") are the single source for physical
locations, shared by every consumer (Contact now; Homepage and Footer later).

- **One query, one policy.** `getStores()` (`STORES_QUERY` in `lib/sanity/queries.ts`) is
  the only site query for stores; a test enforces this. `lib/stores/stores.ts` re-applies
  the rules in code, because Studio validation is not an API-level boundary:
  - *Eligible:* published (site client), `websiteVisible`, `ownerConfirmed`, a valid slug,
    a name and a known kind (`boutique` or `studio`).
  - *Order:* stores with a valid `displayOrder` (a nonnegative integer, the Studio's rule)
    by that value; then stores whose value is missing or invalid (negative, fractional,
    non-numeric), not ordered by it. Ties: `name`, then `_id`. No sentinel number, so the
    order is total and independent of input order; `STORES_QUERY` uses the same order in
    GROQ (`STORE_ORDER_GROQ`). One store per slug (the first in that order).
  - *Details:* private locations (`visitStatus: private`) never expose an address or
    directions; directions must be `https`.
  - *Malformed data* that bypassed Studio validation (API writes, scripts) never throws
    and fails closed: unknown day states, notice kinds or hours statuses are errors, a
    malformed schedule shows no hours, a malformed notice is not shown, and non-string
    text fields are treated as empty.
- **Published means public.** The dataset is public: every published document, field and
  asset is readable through the Sanity API by anyone, whether or not the website renders
  it. Hidden, unconfirmed or ineligible stores, private locations' fields and legacy
  fields are therefore *not confidential* once published. Confidential information
  (e.g. a private studio's address) must never be entered in a published document; the
  Studio refuses an address and directions for private locations for this reason.
- **Opening hours** (`lib/stores/openingHours.ts`, shared by Studio validation and
  display): each of the seven days is explicitly open (1–4 sorted, non-overlapping
  intervals, `HH:mm`, `24:00` only as a closing time, no overnight intervals) or closed;
  confirming hours requires all seven days. Hours are shown only when the store is open to
  visitors and its hours are confirmed. Notices apply on whole dates, inclusive,
  evaluated in Vietnam time (`Asia/Ho_Chi_Minh`); undated notices always apply. Active
  closure and changed-hours notices are labelled ("Temporary closure", "Changed hours",
  with their dates) and take precedence over the regular weekly hours, which are then
  labelled as such; a closure also shows "Closed today". Studio and site use the same
  rules (the Studio also restricts option fields to their listed values).
- **Identifiers and links.** `slug.current` is a store's public identifier (Vietnamese
  normalized to ASCII, never changed after publishing). Anchors are prefixed:
  `store-<slug>`. Store links use `storeHref(slug, storeLinkTargets(...))`
  (`lib/stores/stores.ts`, `lib/contact/locations.ts`): `/contact#store-<slug>` only when
  the Contact page may be linked to (published, via `getPageAvailability()` and the
  navigation policy's `mayLinkToPage()`), `LOCATIONS_SOURCE` is `stores`, and the store
  is among the eligible stores the page renders. Otherwise `/contact` when that page is
  available, or no link. No consumer outside the Contact page is connected yet.
- **Studio.** "Cửa hàng & Liên hệ" holds the Contact page, all stores and "Đủ điều kiện
  hiển thị trên website" (stores that meet the eligibility rules). That list shows
  eligibility, not actual display: nothing from it appears on the site until the locations
  cutover, and then only published versions (whether the list also shows unpublished
  drafts is an onboarding check). Not displayed is not the same as private: see
  "Published means public". New stores start hidden, unconfirmed, not open to
  visitors, with unconfirmed hours, ordered after existing stores. Publishing requires
  owner confirmation (blocking validation). Delete and Duplicate are removed: a store is
  retired by hiding it.

**Business contact.** Public email and phone live in `siteSettings.businessContact`; social
links (Instagram, Facebook, Zalo, Pinterest) in `siteSettings.socialLinks`. The public
email is display-only; the inquiry recipient is never stored in Sanity.

**Source transition** (`lib/contact/contentSources.ts`). Two explicit switches decide where
the Contact page reads from: `LOCATIONS_SOURCE` (`contactPage` embedded locations →
`stores`) and `BUSINESS_CONTACT_SOURCE` (`contactPage` fields → `siteSettings`). Both are
currently `contactPage`, so `/contact` renders exactly as before PR 3 (verified byte-for-byte
against the pre-PR markup). There is no fallback between sources: after a cutover, zero
eligible stores means no locations, and a cleared site-settings field shows nothing; legacy
values never reappear. Each cutover is its own reviewed code change (tests pin the current
values), after:
1. the owner has entered and confirmed the content in the Studio (stores published and
   eligible; site settings published with the public contact details);
2. a backup, and verification on protected staging;
3. for locations, Homepage/Footer links switching to `storeHref()` with
   `storeLinkTargets()` in the same change.
Retiring `contactPage.locations` and the Contact page's contact fields comes later, after
verified cutover and once no query reads them (separate approval for any dataset write).

`/contact?fixture=none|one|all` previews store rendering (including malformed data,
changed-hours notices and invalid display orders) with fictional development
fixtures (`lib/dev/storeFixtures.ts`), never in production builds and never written to
Sanity.

---

## Email — Inquiry Form

The Contact page inquiry form submits via a Next.js Server Action.

- Email delivery is handled by **Resend** (`resend` npm package).
- Until PR 8 the action still reads `contactPage.email` as the destination; PR 8 moves the
  recipient to a server-side environment variable, never a Sanity field (the public
  display email is separate, see "Stores and business contact"). The visitor's submitted
  email is used as the `replyTo` value.
- The Server Action lives at `app/(site)/contact/actions.ts`.
- The form UI is implemented as a `use client` island.
- `RESEND_API_KEY` must be set in `.env.local` (and Vercel environment variables).

---

## Design Tokens

Design tokens are defined as CSS custom properties inside a Tailwind v4 `@theme` block in the global CSS file.

The full token set — colors, typography, spacing — is specified in `docs/project/design-system.md`.

Semantic tokens (e.g. `--color-panel`, `--color-text-primary`) are the source of truth for all app-facing component styling. Raw Tailwind stone utilities are replaced by semantic tokens during the design system implementation pass.

### Class merging

`cn()` in `lib/cn.ts` (clsx + tailwind-merge) joins conditional classes and resolves
`className` overrides. It registers our custom `--text-*`, `--shadow-*` and `--ease-*`
tokens; without that, tailwind-merge reads `text-h3` as a color and drops it next to
`text-text-secondary`. Add any new custom token to `lib/cn.ts` alongside `globals.css`.

### Development fixtures

`lib/dev/` holds development-only fixtures. `/collections?fixture=<name>` swaps in
`lib/dev/collectionFixtures.ts` when `NODE_ENV !== 'production'` via a dynamic import;
production builds never read `searchParams` (the route stays static) and contain no
fixture data. Fixtures never write to Sanity.

## Logo Asset Pipeline

Logo variants are generated from a designer-exported 35-tile SVG strip at `components/icons/logo.svg`. The pipeline lives in `scripts/logo/`:

- `optimize-logo.mjs` — generates all standalone SVG assets into `components/icons/`
- `inspect-logo-tiles.mjs` — read-only tile inventory for the source strip
- `compute-bbox.mjs` — diagnostic bounding-box debugger (not pipeline-critical)

Run `node scripts/logo/optimize-logo.mjs` from the project root whenever `logo.svg` is updated. Generated files are committed to the repo.

The `Logo` component at `components/icons/Logo.tsx` wraps all variants behind a typed `variant` prop. See `docs/brand/logo-system.md` for the full logo system reference.

---

## Sanity Schema

Schema registration order in `schemas/index.ts`:

1. Primitives
2. Links / nav
3. Section objects
4. Documents

Pages have defined section slots. Editors do not assemble pages freely.
