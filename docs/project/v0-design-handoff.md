# v0 Design Handoff (final export, 2026-12-04)

> Engineering handoff for the completed v0 design phase. Records what the final design
> export contains, how it reconciles with production, confirmed and pending decisions, and
> the recommended implementation order. The v0 export is a **design reference**, not a
> replacement for the production architecture (see `architecture.md`, `rules.md`).
>
> Reconciliation performed 2026-12-06; decisions confirmed by the user the same day.

---

## Digital business card strategy (2026-12-10)

Supersedes the ordering in "Recommended implementation sequence" below; the nine-PR plan and
its status are tracked in `roadmap.md`.

**Product decisions**
- **Our Story** is not part of the first launch. The Homepage story teaser ships without a
  CTA until `/our-story` exists; the future canonical route and `/about` redirect strategy
  stand.
- **Collections and products** stay out of navigation until there is meaningful merchandise
  content. Existing work is preserved; direct-route access and indexing are decided
  separately from navigation visibility.
- **Hosting:** protected Vercel staging with the embedded Studio. Verify plan costs,
  deployment protection, collaborator access and Sanity seat requirements first.
- **Language:** Vietnamese-first is provisional, pending owner confirmation. Single-language
  fields are acceptable initially, without committing to document-level localization for
  every future type. Localization stays a separate planning task. Understandable Vietnamese
  Studio labels and descriptions come before owner onboarding.

**Implementation refinements**
- PR 1: the Homepage renders without a published document; fallback and CMS navigation both
  respect page availability (`lib/links/navigationPolicy.ts`).
- PR 2: inspect published documents **and drafts** before assigning singleton IDs or
  reshaping schemas (a Homepage draft may exist); back up first; additive migrations; no
  permanent deletion without explicit approval; Studio singleton controls are not
  data-level uniqueness; explain staging protection, dataset visibility, draft access and
  editor permissions before onboarding; never expose privileged tokens.
- PR 3: one shared store order; multiple intervals per day, closed days, appointment-only,
  private, holiday notices and unconfirmed hours; website visibility separate from owner
  confirmation and visiting status; preserve existing Contact data; the private form
  recipient lives server-side (environment variable), not in a hidden Sanity field; Homepage
  store links must work with the current Contact page (compatible anchors early, or plain
  `/contact`). **Implemented as decided on 2026-12-23** (`architecture.md` → "Stores and
  business contact"): document type `store` with kinds `boutique`/`studio`; only published,
  visible, owner-confirmed stores with valid slugs are listed; publishing requires owner
  confirmation; Delete and Duplicate removed; site-wide contact in `siteSettings`
  (`businessContact` plus the existing `socialLinks`); private locations publish no address;
  anchors `store-<slug>`; explicit source cutovers with no legacy fallback. Official store
  content is entered and confirmed by the owner in the Studio, gradually, during onboarding.
- PR 4: preserve drafts; every section except the hero optional; hide merchandise fields
  without destroying values; keep hotspot, alt text and guidance; Studio organized for a
  nontechnical owner. **Implemented as decided on 2026-12-24** (`architecture.md` →
  "Homepage content model"): incomplete optional sections warn instead of blocking;
  `aboutTeaser` kept (no migration); story body as plain-text paragraphs (≤ 600); 2–8 craft
  stages, no `titleVi` before the localization decision; hero image required to publish;
  store-kind labels and the contact link label application-controlled; Releases and
  Scheduled drafts off for the discard safeguard; an explicit Homepage rendering switch
  (`HOMEPAGE_SOURCE`) keeps the fallback until PR 5's reviewed cutover (switched to
  `homePage` 2026-12-25; the fallback still renders until a Homepage is published).
- PR 5: the v0 Homepage sections render from the published document by section state
  (`architecture.md` → "Homepage rendering"), with production Navbar and shared chrome;
  decisions of 2026-12-25: paper-toned hero legibility gradient from `lg`; English
  application-controlled labels until localization; Homepage lists eligible Store documents
  before the locations cutover (links to `/contact`); compact store hours with notices
  first; text-only craft cards when no stage has an image; legacy Homepage components
  removed; filled bamboo buttons for the hero and stores CTAs (the fallback keeps its
  outlined button); whole-row store links named by the store name; a smaller phone size
  for long brand-statement quotes.
- Later PRs: preview never exposes drafts or tokens to unauthorized visitors; deprecated
  fields are removed only after verified migration and no remaining queries; without Resend
  the site still offers working direct contact channels; every PR leaves the app functional.

---

## Design reference location

| Material | Location | Status |
| -------- | -------- | ------ |
| Final v0 export (source of truth) | `v0-import/final-design-2026-12-04/` | Active reference (gitignored, read-only) |
| Final mobile audit (authoritative) | `v0-import/mobile-design-audit/index.html` + `img/` (15 screenshots) | Active reference |
| Preliminary mobile audit | `v0-import/mobile-design-audit/mobile-audit.md` | Superseded; supplementary notes only |
| Previous v0 export (2026-10-26) | `v0-import/gom-nha-tran/` | To be archived outside the repo by the user (original ZIP preserved) |

`v0-import/` is excluded by `.gitignore` and `tsconfig.json` and is not imported by
application code; production builds pass with it present.

**Import integrity (verified 2026-12-06):** 110 source files; every `@/` import resolves;
all 6 external libraries used are declared in `package.json`; all 33 referenced images exist
and none are unused. The previous export's 54 files are all present in the final export
(42 identical, 12 refined, none of substance removed).

---

## Confirmed decisions (2026-12-06)

1. **Our Story route.** `/our-story` is the **approved future** canonical public route.
   **Currently implemented and live: `/about`** (`app/(site)/about/page.tsx`), which stays
   in place until the Our Story PR ships. That PR adds `/our-story`, a permanent redirect
   from `/about`, and updates internal references (`resolveLink` `ROUTE_MAP`, nav fallback,
   CTAs). Keep the existing Sanity
   `aboutPage` document type unless a compelling architectural reason to migrate appears.
   Supersedes the 2026-10-23 decision that `/about` is canonical.
2. **Stores.** Centralized, reusable Sanity store documents. The Homepage, Stores & Contact
   page and Footer consume shared store data; no duplicated store content. Official names,
   addresses, hours and visiting information await business-owner confirmation.
3. **Multiple collections.** Products can belong to multiple collections (reaffirms the
   2026-10-23 requirement; current schema holds a single `collection` reference).
4. **Production-specific chrome is retained.** The approved Navbar behaviour (sticky, fixed
   height, no shrink-on-scroll, no bottom border, dropdown mobile menu), header dimensions
   (80px / 112px from `lg`) and existing design-system decisions stay unless explicitly
   reviewed later. Where v0 differs (fixed blurred header, scroll-state hairline,
   full-screen drawer), production wins.

---

## Pending business-owner decisions

Do **not** finalize the associated schemas until these are clarified.

| Decision | Blocks |
| -------- | ------ |
| Primary website language and English localization scope (Vietnamese-first likely, not final) | Locale model, language switcher, `lang` handling, bilingual fields |
| Merchandise taxonomy and category relationships | Product/collection/category schema |
| Product variation architecture — SKU identity, prices, inventory, variants vs separate listings | Product schema, variation selector, related-pieces logic |
| Existing merchandise and inventory management practices | Product schema, `inStock`/availability, any external ID sync |
| Official store names and visiting arrangements | Store content and its cutover only (schema implemented in PR 3) |
| Product pricing, availability and inquiry requirements | Pricing display, availability states, inquiry flow |

---

## Page-by-page status

| Page | v0 route | Production | Notes |
| ---- | -------- | ---------- | ----- |
| Homepage | `/` | ⬜ Old sections on canvas | v0: hero, story teaser, featured collection, craft process, brand statement, stores. No Vietnamese or empty-state variants designed |
| Our Story | `/our-story` (approved future canonical) | ⬜ Old design, live at `/about` | Variants `?variant=long` (Vietnamese) / `sparse` / `empty` |
| Collections index | `/collections` | ✅ v0 (PR #8) | Final export adds: hidden collections, gallery bottom-padding fix, stacked card meta, intro `className` |
| Collection detail | `/collections/[slug]` | ⬜ Old | `?count`, `?lang=vi`, empty-collection state |
| Product detail | `/products/[slug]` | ⬜ Old | Variations, unavailable combinations, lightbox, related pieces, story |
| Stores & Contact | `/contact` | ⬜ EditorialPanel on canvas | `?variant=one/none/sparse/dense/vi`, form states, opening hours, illustrative notices |
| Navbar | — | ✅ PR #10 (production variant retained) | — |
| Footer | — | ⬜ Minimal canvas footer | v0 deep bamboo footer; needs approval |

**Design gaps to confirm with the designer:** no Vietnamese variant for Homepage,
Collections index, header or footer; no Homepage empty states. Store naming conflicts within
the export (Homepage "Old Quarter" / "Tây Hồ" vs Contact "Boutique 1" / "Boutique 2";
anchors changed from `#old-quarter`, `#tay-ho`, `#bat-trang` to `#boutique-1`,
`#boutique-2`, `#studio`) — all placeholder, resolved by the official store decision.

**Porting rules:**
- Do not copy v0's `pt-[calc(var(--header-height)+…)]` hero offsets: v0's header is
  `position: fixed`; production's is sticky and in flow, so the offset would double-count
  (production `CollectionsIntroSection` already drops it).
- v0 content, prices, specs and AI-generated photographs are placeholders
  (`v0-import/final-design-2026-12-04/lib/content-products.ts` header); its variant/relationship structures are explicitly
  not schemas.
- v0 `?lang` / `?variant` / `?count` previews are development-only; production uses
  `lib/dev/` fixtures behind the same rule.

---

## Mobile audit reconciliation (final HTML report)

Source of truth: `v0-import/mobile-design-audit/index.html`. Primary viewport 390px, selective
checks at 320px and 768px; audit of the v0 build, no code changed. All nine findings are
still present in the final v0 export.

| # | Pri | Finding (final audit) | Recommended fix | Production applicability |
|---|-----|------------------------|-----------------|--------------------------|
| 1 | P0 | Our Story renders without Navbar/Footer; 132px blank top | Shared layout; drop page-level top padding | **Resolved architecturally** — `app/(site)/layout.tsx` renders Navbar + Footer for every page, and production does not add header offsets. Re-verify when `/our-story` is built |
| 2 | P0 | Homepage featured grid breaks letter by letter at 320px, 3-line names at 390px | Stacked card (name → Vietnamese name → price) below `md` | **Outstanding** — apply when porting the Homepage; final export's `ProductCard meta="stacked"` provides it |
| 3 | P1 | 96px section padding → ~192px gaps on mobile | ~64px (`py-16`) below `md`, 96px from `md` | **Outstanding, live** — production `--section-space: 6rem` base; affects `/collections` today. Shared-token change, desktop untouched |
| 4 | P1 | Inline link tap targets 18–27px (product "Part of", breadcrumb, footer) | ≥44px hit area without visual change | **Outstanding** — apply in Product, breadcrumb and Footer ports; audit existing production links during Footer work |
| 5 | P1 | No language switcher; Vietnamese only via dev `?lang=vi` | Decide whether it ships; design header/drawer placement | **Blocked** on the language decision (pending) |
| 6 | P2 | Drawer links vertically centred, ~230px gap | Anchor links under header | **Not applicable** — production mobile menu is a dropdown with links at the top (decision 4). Revisit only if the v0 drawer is adopted |
| 7 | P2 | Footer "Visit" hours break inside a time range | `whitespace-nowrap` per range | **Outstanding** — apply in the Footer migration |
| 8 | P2 | Missing-photo fallback tile at 4:5 fills a 320px screen | Shorter ratio (e.g. 4:3) for fallback only | **Outstanding** — Product port |
| 9 | P2 | Product at 768px: full-width 4:5 photo (~880px) pushes name/price below fold | Cap gallery height at `md` or go two-column earlier | **Outstanding** — Product port |

**Final audit — complete list of verification limitations (its section 5), carried forward
as outstanding:**
- **Language switcher** — not audited; none has been built.
- **Collections index with one, two or no collections** — no fixture existed and none was
  created; the auditor reasoned from code that a single-column list only gets shorter.
  (Production `/collections` was separately verified at 0–9 collections on 2026-10-21.)
- **Collection Detail "Show more pieces"** — no collection has enough pieces to show the
  button; checked in code only (`v0-import/final-design-2026-12-04/components/collection/product-grid.tsx`).
- **Collection Detail one- and two-product grids** — not viewed separately.
- **Product unavailable / not-made combinations** — fixtures exist (`coc-eo-ket-tinh`,
  `bo-am-chen-ve-sen?lang=vi`) but the disabled state was not stepped through on touch.
- **Our Story `?variant=sparse|long|empty`** — fixtures exist; not viewed at 390px.
- **Real devices** — iOS Safari address-bar resizing, safe areas and real touch input
  untested; everything was emulated in Chromium.
- **Contrast** — checked by eye; no ratios measured.

The audit also notes Stores & Contact form states and dense/Vietnamese variants were
checked in an earlier contact refinement pass, not in this audit.

**Supplementary notes from the preliminary audit (`mobile-audit.md`):**
- Featured grid: below ~360px also consider dropping the second column's vertical offset.
- Section rhythm: keep the larger spacing on full-bleed colour bands (craft, contact) if desired.
- Product 768px: a landscape (~4:3) main photo between `md` and `lg` is the smaller change.
- Collection cards: replace `line-clamp-3` truncation with a complete one-sentence lede
  (production `CollectionCard.tsx` clamps today → needs an editorial `summary` field).
- Product breadcrumb wraps at 390px: hide the current page on mobile or show only the parent.
- Drawer arrows (→) are small next to 32px links (v0 drawer only).
- The preliminary audit praised the header hairline; production removed it by decision (4).

---

## Outstanding verification

- Standalone v0 export runtime (install + run) — deliberately deferred; remains unverified.
- The final audit's "not verified" list above.
- 768px review of pages other than Product Detail.
- Studio editing of new schemas as they are introduced.

---

## Recommended implementation sequence

Agreed 2026-12-06: proceed independently of the outstanding merchandise decisions.

**Proceeding now (independent of business-owner decisions):**
1. **Responsive design-system refinements** — mobile section spacing (audit #3), Collections
   gallery bottom-padding fix, and applicable shared CSS corrections.
2. **Footer design review and integration** — requires explicit visual approval; includes
   audit #4 (footer links) and #7, and the `a { color: inherit }` layering fix. Store column
   uses placeholder/fallback content until store data exists.
3. **Our Story routing and editorial components** — `/our-story`, permanent redirect from
   `/about`, internal reference updates, `aboutPage` extended with the v0 editorial
   sections. Language handling follows the current English + `lang="vi"` brand-content
   convention.
4. **Homepage editorial sections** — hero, story teaser, craft process, brand statement.
5. **Contact page and Resend integration** — paper ground, form treatment, `RESEND_*` env vars.
6. **Centralized store schema review, then implementation** — propose the shared schema and
   its consumers (Homepage, Contact, Footer) for review; implement the structure once
   approved. Official store content is entered after business-owner confirmation.

**In parallel (planning only):** localization architecture investigation. No localization
implementation or schema decisions are finalized until the language requirements are
confirmed.

**Deferred (blocked on business-owner decisions):**
- Product taxonomy, variations, SKU/pricing/inventory relationships and the product schema
  (including multiple collections).
- Merchandise-dependent page integrations: Homepage featured collection (audit #2),
  Collection detail, Product detail (audit #4, #8, #9).
- Language switcher (audit #5) and bilingual fields.
- Collection schema additions (hidden flag, `summary` lede) — scheduled with the
  content-model work.

**Sequencing dependency (not a business decision):**
- Flip `body` / `Canvas` to the paper ground only after every page has migrated off the
  canvas ground; follow with a 768px and real-device verification pass.
