# Architecture

> Engineering blueprint. Routing, data layer, component patterns, and caching.

---

## Routing

The site uses the Next.js App Router under `app/(site)/`.

| Route                 | File                                  |
| --------------------- | ------------------------------------- |
| `/`                   | `app/(site)/page.tsx` (the published Homepage when its hero is complete, otherwise the built-in fallback; `HOMEPAGE_SOURCE` in `lib/home/homepageSource.ts`) |
| `/about`              | `app/(site)/about/page.tsx` (current, live). Approved future canonical route: `/our-story`, with a permanent redirect from `/about`; not yet implemented. `aboutPage` document type kept |
| `/collections`        | `app/(site)/collections/page.tsx`     |
| `/collections/[slug]` | `app/(site)/collections/[slug]/page.tsx` |
| `/products/[slug]`    | `app/(site)/products/[slug]/page.tsx` |
| `/contact`            | `app/(site)/contact/page.tsx` (Stores & Contact; store sections anchored at `#store-<slug>` once stores are the locations source) |
| `/api/draft-mode/enable`, `/api/draft-mode/disable` | Draft preview entry and exit, POST only (PR 6, "Draft preview" below) |

The `(site)` route group applies shared layout without affecting the URL.

The Sanity Studio is mounted at `/studio` under `app/studio/`.

---

## Data Layer

All CMS data flows through named query functions in `lib/sanity/queries.ts`.

### Rules

- Routes and layouts call named query functions directly.
- Section components receive data via props from their parent route or layout.
- Never call `sanityFetch` or the Sanity client directly from components or routes.
- The only other client is the server-only draft client (`lib/sanity/draftClient.ts`),
  used solely by draft preview through `lib/preview/` ("Draft preview (PR 6)").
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

Draft preview reads bypass this cache entirely (`cache: 'no-store'`, no tags) and render
only in Next.js Draft Mode, whose responses are `private, no-store`; ordinary requests
keep the static, ISR-cached pages ("Draft preview (PR 6)").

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
locations, shared by every consumer: Contact (after the locations cutover), the Homepage
store list (PR 5, once a Homepage with a complete hero is published) and, later, the Footer.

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
  available, or no link. The Homepage store rows (PR 5) are the only consumer outside the
  Contact page, and use exactly these functions; the Footer is not connected yet.
- **Studio.** "Cửa hàng & Liên hệ" holds the Contact page, all stores and "Đủ điều kiện
  hiển thị trên website" (stores that meet the eligibility rules). That list shows
  eligibility, not actual display. The Contact page still shows its embedded locations
  (`LOCATIONS_SOURCE`). Since the Homepage source cutover, published eligible stores
  appear in the Homepage store list as soon as a Homepage with a complete hero and a
  complete stores section is published, even before the locations cutover; after the
  locations cutover, also on Contact. Only published versions are ever shown
  (whether the list also shows unpublished drafts is an onboarding check). Not displayed is not the same as private: see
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
against the pre-PR markup, and again after PR 5). These switches govern the Contact page
only. The Homepage has its own switch, `HOMEPAGE_SOURCE` (`lib/home/homepageSource.ts`,
`homePage` since the PR 5 cutover); when it renders the CMS document, its store list always reads
Store documents, whatever `LOCATIONS_SOURCE` says. `LOCATIONS_SOURCE` decides only where
Homepage store rows link: `/contact` before the locations cutover (when that page may be
linked to), the store's `/contact#store-<slug>` section after it. The switches are
independent, so four states are possible:

| `HOMEPAGE_SOURCE` | `LOCATIONS_SOURCE` | Homepage | Contact locations |
|---|---|---|---|
| `fallback` | `contactPage` | fallback page, no stores | embedded locations |
| `homePage` (current) | `contactPage` (current) | Store documents, rows link to `/contact` (fallback page until a Homepage with a complete hero is published) | embedded locations |
| `homePage` | `stores` | Store documents, rows link to their sections | Store documents |
| `fallback` | `stores` | fallback page, no stores | Store documents |

In the second state the two pages can disagree, because they read different sources:
reconcile the Contact page's embedded locations with the Store documents before official
Store content is published (`hosting.md` → "Owner access"). There is no fallback between sources: after a cutover, zero
eligible stores means no locations, and a cleared site-settings field shows nothing; legacy
values never reappear. Each cutover is its own reviewed code change (tests pin the current
values), after:
1. the owner has entered and confirmed the content in the Studio (stores published and
   eligible; site settings published with the public contact details);
2. a backup, and verification on protected staging;
3. for locations, every store link going through `storeHref()` with
   `storeLinkTargets()`. The Homepage already does (PR 5), so the locations cutover needs
   no Homepage change; a Footer store list, if added, must do the same.
Retiring `contactPage.locations` and the Contact page's contact fields comes later, after
verified cutover and once no query reads them (separate approval for any dataset write).

`/contact?fixture=none|one|all` previews store rendering (including malformed data,
changed-hours notices and invalid display orders) with fictional development
fixtures (`lib/dev/storeFixtures.ts`), never in production builds and never written to
Sanity.

---

## Homepage content model (PR 4)

`homePage` (canonical singleton) follows the v0 Homepage, in reading order: **Phần mở đầu**
(`hero`), **Câu chuyện** (`aboutTeaser`, the v0 story teaser; name kept, no migration),
**Quy trình làm gốm** (`craftProcess`), **Thông điệp** (`brandStatement`), **Cửa hàng**
(`storesSection`) and **SEO**. No page builder: fixed slots only.

- **Section states** (`lib/home/sections.ts`, shared by Studio validation and
  rendering ("Homepage rendering"); accepts raw Studio and GROQ-projected shapes, with identical results):
  *absent* (nothing meaningful: blank text, empty lists, an image slot without an upload,
  whatever else it holds, such as alt text alone, an untouched CTA), *incomplete* (started
  but missing its minimum: a Studio **warning**, not rendered), *invalid* (the section's
  own content breaks a limit the Studio also enforces: text too long, an uploaded image
  without alt text or with alt text/caption too long, more than 8 stages: field
  **errors**), *complete* (rendered). Minimum content: hero — headline and image (the only
  required section; drafts save without the image); story — headline, body (paragraphs
  separated by blank lines, ≤ 600) and image; craft — title and 2–8 stages, each with a
  title (text and image optional); brand statement — quote; stores — title (rendering also
  needs at least one eligible store). Nested fields of optional sections carry no
  "required" rules, so an unfinished stage cannot block publishing. A section's optional
  CTA is **not** part of its state.
- **Images** (`sanity/imageValidation.ts`): alt text is required once an image is
  uploaded. On the Homepage an image slot without an upload counts as empty; other
  documents keep the previous rules. Hotspot stays on every image.
- **CTAs** (`lib/links/cta.ts`, `sanity/ctaValidation.ts`, shared `cta`/`link`): a CTA with
  neither label nor destination is absent (including the Studio's default
  `linkType: internal`); a partial CTA is an error naming what is missing; only the active
  link type's destination counts (stale values never satisfy it). Navigation links stay
  strict. An internal destination is complete only as a raw reference with a nonblank
  `_ref` or a projection with a known document type (`INTERNAL_LINK_TYPES`); completeness
  says nothing about availability. An external address that `getSafeHref` would not render
  (e.g. `javascript:`) is an error. A complete CTA to a destination the navigation policy
  will not link to yet (About, collections, products, our own domain as an external URL)
  gets a warning.
- **Inactive legacy fields:** `featuredCollections`, `featuredProducts` and the story CTA
  (`aboutTeaser.cta`, Our Story deferred) are hidden and read-only, values kept, with no
  rules and weak references, so neither our rules nor Sanity's built-in checks block
  publishing. The weak setting applies to references written from now on; stored strong
  references stay as they are (Sanity changes a stored reference's strength only when an
  editor clicks the reference input's mismatch button, and these inputs are never shown;
  sanity 5.12, re-check after an upgrade). No migration; production currently stores no
  references in these fields. Hidden fields are **not** a runtime safeguard; since PR 5 the
  Homepage query does not project them at all ("Homepage rendering").
- **Shared data:** the Homepage holds no store data. Store names, addresses, hours, notices
  and contact details come from `getStores()`; store-kind labels, the contact link label
  and destination (`storeLinkTargets()`/`storeHref()`) are application-controlled. No
  bilingual fields before the localization decision.
- **PR 5 rendering requirements** (three separate questions):
  1. *Can it be published?* Studio field validation, the authority.
  2. *Does a section render?* Only when `sectionState(kind, projected).status ===
     'complete'`; invalid content is never rendered partially.
  3. *Does its button render?* Only when `renderableCta(cta, availability)`
     (`lib/links/navigationPolicy.ts`) returns a CTA: complete, label ≤ 30 characters,
     and a link that passes the navigation check (safe URL, not our own domain, policy,
     publication; unknown availability means no button). Otherwise **only the button is
     left out**: an otherwise complete Hero is never suppressed because of its CTA.
  Rendering reads published, projected data only; tests pin both rules
  (`lib/home/sections.test.ts`, `lib/links/navigationPolicy.test.ts`).
- **Rendering switch:** `HOMEPAGE_SOURCE` (`lib/home/homepageSource.ts`) is `'homePage'`
  since the PR 5 cutover (a reviewed commit after the rendering was verified; a test pins
  the value). The route and its metadata read the **published** `homePage` document only
  (no token, no drafts): publishing a Homepage with a complete hero changes the live site,
  and until then `/` renders the built-in fallback. `'fallback'` remains the rollback
  setting: the document is then never read.

---

## Homepage rendering (PR 5)

`/` renders the v0 Homepage from the projected `homePage` document, decided once per
request by a pure view model and shared by the page and its metadata.

- **Pipeline** (`app/(site)/page.tsx`): source switch → `getHomePage()` (published, canonical
  ID, `homePage` tag) → `resolveHomepage(page, { availability, stores, locationsSource,
  today })` (`lib/home/homepage.ts`) → section components (`components/sections/Home*`), or
  the built-in fallback. `getStores()` and `getPageAvailability()` are read alongside;
  stores only when there is a document. React `cache()` dedupes the loader between the page
  and `generateMetadata`. The view model does no fetching, caching, authentication or
  draft-mode work; PR 6 preview feeds it drafts through the same pipeline ("Draft
  preview (PR 6)").
- **Query** (`HOME_PAGE_QUERY`): exactly the rendered fields — hero (eyebrow, headline,
  subheadline, image, CTA), story (eyebrow, headline, body, image, detail image), craft
  (eyebrow, title, intro, stages with `_key`, title, body, image), brand statement, stores
  section copy, SEO. The legacy featured sections and the story CTA are **not projected**,
  so they can never render; their schema fields and stored values are untouched. Types
  (`SanityHome*` in `lib/sanity/types.ts`) are nullable: a published document may hold any
  subset. Tests evaluate the query with groq-js (a declared dev dependency, at the version
  Sanity resolves) against an in-memory dataset (`lib/sanity/homeQuery.test.ts`).
- **Eligibility:** `sectionState()` alone. No document, or a hero that is not complete,
  renders the fallback (the page exists before content does). Each optional section renders
  only when complete, and the route renders a section only when the view model includes
  it, so incomplete content leaves no heading, container or spacing. The stores section
  also needs at least one eligible store.
- **Normalization:** blank or whitespace-only text becomes null; an image renders only with
  an upload and alt text; unstarted craft stages are dropped; the story body splits on blank
  lines; quotation marks the editor typed around the brand statement are removed (the page
  adds them). Craft image frames appear only when at least one stage has an image (others
  then show the brand seal); otherwise the cards are text-only.
- **CTAs:** the hero CTA renders only via `renderableCta()` and `SmartLink`; when it fails
  only the button is left out. The stores button ("Visit our stores") and the store-kind
  group labels are application-controlled (English, like the Contact page, until the
  localization decision); the button links to `/contact` only while that page may be
  linked to.
- **Stores:** only `getStores()`; links only via `storeLinkTargets()` and `storeHref()`.
  Before the locations cutover (`LOCATIONS_SOURCE = 'contactPage'`) rows link to `/contact`
  when it is published, otherwise nowhere; after it, to their `/contact#store-…` sections,
  with no Homepage change. Both Contact source switches are unchanged, so in the
  transition the Homepage may list Store documents while Contact still shows its embedded
  locations: reconcile them before official Store content is published (`hosting.md` →
  "Owner access"). Rows show the name, the address (private locations: the area label
  only), a visit-status label when not simply open, active closures ("Closed today") and
  changed hours first, then the confirmed regular week compactly ("Every day …", or
  merged day ranges), labelled "Regular hours" while an exception applies. Rows are
  grouped by kind but keep the shared store order (`compareStores()`: `displayOrder`, then
  name, then `_id`): groups appear in the order of each kind's first store, and rows keep
  that order within their group, so a kind's later stores join its group even when another
  kind's store comes between them overall. Labels and this
  precedence live in `lib/stores/storePresentation.ts`, shared with the Contact store list.
  Notices are evaluated on `vietnamDate()` (Asia/Ho_Chi_Minh) at render time, within the
  60-second revalidation window.
  A linked row is one focus target; its accessible name is the visible store name only
  (`aria-labelledby`), so the hours and notices inside it are not read as link text. The
  label's element ID is `home-` plus the store's public anchor ID (`home-store-<slug>`):
  built from a validated slug, unique per row (one store per slug), and never equal to a
  Contact section ID.
- **Metadata** (`homepageMetadataInput()`): fallback — the fallback intro, ignoring the
  unrendered document's SEO; CMS — page SEO, then the hero subheadline (description) and
  hero image (social image), then site defaults.
- **Hero legibility:** from `lg` the copy sits over the full-bleed photograph with the
  paper-toned `hero-scrim` (`app/globals.css`): 94% paper across the copy column, fading
  over 24rem. Worst case (black under the copy) keeps every text colour at AA (≥ 5.0:1).
  Below `lg` the copy sits above the image on paper. The hero image animates scale only,
  never opacity, so it stays eligible for LCP.
- **Brand statement:** a `figure` with `blockquote` and `figcaption`; the seal is decorative
  (`aria-hidden`). Quotes over 120 characters (of 200) step down below `sm` to 1.75rem at
  line-height 1.32, so a maximum-length Vietnamese quote does not run to eleven narrow lines
  at 320px; shorter quotes and all quotes from `sm` keep the display size.
- **Story images:** the detail image's 8px frame is the page colour, so below `lg` it
  overhangs the column by its own width; the visible photographs then span the content
  column evenly. From `lg` the composition sits in its grid column unchanged.
- **Language:** editor text carries no `lang` attribute (localization undecided); Homepage
  headings use the Vietnamese-safe line heights regardless.

---

## Draft preview (PR 6)

Signed-in editors preview **unpublished Homepage and Store content** on `/` before
publishing. Operations (token, environment, owner workflow, rollback, PR 9 gate):
`hosting.md` → "Draft preview (PR 6)".

**Same route, Next.js Draft Mode.** No separate preview route or renderer. `/` stays
static with its one-minute revalidation for everyone else: Draft Mode is read first and
request cookies only when it is enabled (`lib/preview/server.ts`), so static renders never
touch them, and Draft Mode responses are rendered on demand as `private, no-store`.

**Authorization** — drafts render only when all of these hold (`resolvePreviewState`,
`lib/preview/state.ts`); otherwise published content:

| Condition | Where |
| --------- | ----- |
| `GNT_DRAFT_PREVIEW_ENABLED` is exactly `true`, a project ID and a read token exist | `lib/preview/config.ts` |
| Next.js Draft Mode is enabled (its documented API; the cookie is never handled directly) | enable route |
| A signed session cookie `gnt-preview-session` is valid: HMAC-SHA256 with a key derived from the token (HKDF), constant-time comparison, absolute expiry one hour after entry, never extended, checked on every request; host-only, HttpOnly, Secure in production, SameSite=Lax | `lib/preview/session.ts` |

States: `off` (no Draft Mode: everyone ordinary), `active` (drafts), `ended` (Draft Mode
cookie left but session expired, preview switched off or token rotated: published content
with a notice and an exit button).

**Entry** (`app/api/draft-mode/enable/route.ts`, POST only). Checks in this order, each
independently: preview configured (else 404) → same-origin POST: `Origin` equal to the
request origin, `Sec-Fetch-Site` `same-origin` when sent (else 403) → a URL-encoded form
body (UTF-8 if a charset is given; else 415) of at most 1 KB counted on the bytes actually
read, with or without `Content-Length` (else 413; unreadable, not UTF-8 or an invalid
`Content-Length`: 400) → a well-formed `secret` from that body, matching a **personal** preview secret
(`fetchSecretQuery` from `@sanity/preview-url-secret`, raw perspective, uncached, with the
token): a draft document under 1 hour old (`SECRET_TTL`, checked by the query and again in
code) for a Studio on the same origin (`lib/preview/secret.ts`; else 401). The
shared-access secret is never queried. Then Draft Mode is enabled, the session cookie
set, and the response is a 303 to the fixed path `/`. No destination is read from the
request; responses are uncached with `Referrer-Policy: no-referrer`; nothing is logged.
The logic is in `lib/preview/handlers.ts`; the route only wires in Draft Mode, cookies and
the draft client, which is created inside the handler's error handling. Any unexpected
failure (draft client initialization, Draft Mode, cookies) is a generic, uncached 500 that
sets no authorization cookie: Draft Mode is enabled only after every check passes and the
session is signed, and is disabled again if the session cookie cannot be set.
`next-sanity`'s `defineEnableDraftMode` is deliberately not used: it accepts shared
secrets, forwards Vercel bypass parameters, takes destinations from the URL and logs the
client (with its token) on errors in development.

**Studio action** (`sanity/previewAction.tsx`, on `homePage` and `store` only; wording in
`sanity/previewEntry.ts`). Two clicks, no pre-opened window. The action's click creates
a personal secret with the editor's own session (`createPreviewSecret`: writes one
`sanity.previewUrlSecret` draft and deletes expired ones; nothing else; `prepareSecret()`
never throws, so the button always becomes usable again). A confirmation dialog then
offers **Mở bản xem trước**; that fresh click POSTs the secret in a hidden form field to
the enable route into a new tab (`target="_blank"`, `rel="noopener"`), and the form is
removed from the Studio page at once, whether or not the submission succeeded. A
pre-opened named window was rejected: in Chrome, a form with `rel="noopener"` submitted
into a named window opened earlier by `window.open` reuses that window and keeps its
`window.opener` (checked 2026-12-27), so `noopener` only works for a new tab, and only a
fresh click reliably lets the browser open one. No Presentation tool, shared links or visual
editing.

**Exit** (`app/api/draft-mode/disable/route.ts`): same-origin POST only (the indicator's
button); disables Draft Mode, expires the session cookie, 303 to `/`. Works even when
preview is no longer configured.

**Reading drafts** (`lib/sanity/draftClient.ts`, `import 'server-only'`): perspective
`drafts`, no CDN, no stega, every fetch `cache: 'no-store'` without tags, Viewer token.
`lib/preview/draftReader.ts` reuses `HOME_PAGE_QUERY`, `STORES_QUERY` and
`selectPublicStores()`, so eligibility, privacy, ordering and duplicate-slug handling are
the published rules. `readHomepage()` (`lib/home/homepageSource.ts`) applies
`HOMEPAGE_SOURCE` to published and draft readers alike: `'fallback'` disables draft
rendering. Page availability, site settings, navigation and the Contact page stay
published; the Contact switches are unchanged. A failed draft read (e.g. a revoked token),
including a draft client that fails to initialize, renders `PreviewUnavailable` instead of
any content; an unexpected failure while reading the preview state counts as `ended`.

**Indicator and indexing.** `app/(site)/layout.tsx` renders `PreviewBanner` (Vietnamese:
what is previewed, that it applies to every tab of the browser, one-hour limit, exit
button) on every site page in Draft Mode, and sets `robots: noindex, nofollow` for those
renders regardless of `SITE_INDEXING`. Crawlers never hold the cookies. Pages already
open in other tabs reflect entry, expiry and exit on their next request or refresh.

**Without deployment protection (PR 9).** None of the above relies on Vercel protection:
draft documents and preview secrets are drafts, unreadable without a token; secrets can
only be created by project members with write access; the token is server-only; sessions
are signed and short; preview responses are never cached or indexed. The gate is in
`hosting.md` → "PR 9 security gate".

**Tests:** `lib/preview/access.test.ts` (switch, sessions, request and secret checks),
`lib/preview/draftReader.test.ts` (draft queries and store rules on a modelled drafts
perspective, client and token source checks), `lib/preview/routes.test.ts` (state, route
responses and handler source checks, indicator), `sanity/previewEntry.test.ts` (Studio
action), plus the robots and source-switch tests.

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

`lib/dev/` holds development-only fixtures. `/collections?fixture=<name>`,
`/contact?fixture=<name>` and `/?fixture=<name>` swap in `lib/dev/collectionFixtures.ts`,
`storeFixtures.ts` and `homeFixtures.ts` when `NODE_ENV !== 'production'` via a dynamic
import; production builds never read `searchParams` (the routes stay static) and contain no
fixture data. Fixtures never write to Sanity.

Homepage fixtures (`lib/dev/homeFixtures.ts`, listed at the top of the file) combine a
document (`missing`, `hero-incomplete`, `hero-invalid`, `hero-only`, `complete`,
`optional-incomplete`, `optional-invalid`, `images-none`, `images-mixed`, `cta-hidden`,
`cta-unsafe`, `cta-external`, `cta-contact`, `hero-light`, `hero-dark`, `hero-busy`,
`long-vi`) with `&stores=none|one|many`, `&contact=off` (Contact unpublished) and
`&locations=stores` (links after the locations cutover). Content is fictional and marked
"ví dụ"; images are generated SVG placeholders.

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

Shared objects (`cta`, `link`, `imageWithAlt`, `seo`, `hero`) have Vietnamese labels; their
rules are context-aware where noted in "Homepage content model" and unchanged for other
consumers (tests in `sanity/homeSchema.test.ts` and `sanity/imageValidation.test.ts`).

**Studio safeguards** (`sanity/singletonGuards.ts`, `sanity/studioOptions.ts`):
singletons have no Duplicate or Delete; "Discard changes" on a singleton is disabled unless
a published version is known to exist (fails closed while loading), since for a draft-only
singleton it would delete the only copy. Releases and Scheduled drafts are off: they
install the Releases tool, which enables a second discard entry point (the Draft chip's
context menu) that bypasses document actions. Stores keep Sanity's ordinary discard. Both
depend on Sanity 5.12 internals: repeat the browser acceptance checks
(`hosting.md` → "Owner access") after every Sanity upgrade.
