# Roadmap

> Task tracker. Claude updates this as work progresses.
> This roadmap tracks product-level features, not individual code changes.
> Status: ✅ Done · 🔄 In Progress · ⬜ Planned

---

## Current milestone — Digital business card (decided 2026-12-10)

The first launch is GNT's official digital business card: discover the brand, understand
the craft, find the stores and opening hours, and contact the business. The merchandise
showroom stays in the vision but does not block this milestone. Decisions and refinements:
`docs/project/v0-design-handoff.md` → "Digital business card strategy".

| # | PR | Status |
| - | -- | ------ |
| 1 | Link safety (homepage fallback, navigation policy) + responsive refinements | ✅ |
| 2 | Studio foundation (singletons, backups, structure) + protected Vercel staging — merged (#14) and cutover complete 2026-12-23 (`docs/project/hosting.md`) | ✅ |
| — | **Privacy remediation** — personal contact details in published contact pages replaced with business details (2026-12-22; `docs/project/hosting.md` → "Dataset privacy") | ✅ |
| 3 | Shared Store documents + business contact details — content model and data foundation, merged (#16); Contact page still renders its legacy sources until the explicit cutovers (`architecture.md` → "Stores and business contact") | ✅ |
| 4 | Homepage content model — v0 sections in the Studio, optional sections warn instead of blocking, legacy fields hidden, Homepage rendering switch kept on the fallback, "Discard changes" safeguard — merged (#17) (`architecture.md` → "Homepage content model") | ✅ |
| — | **Owner account onboarding** — the owner joined Vercel and Sanity and opened the protected staging site and the hosted Studio with her own account (reported 2026-12-25; `hosting.md` → "Owner access"). Roles confirmed 2026-12-25: Vercel Billing, Sanity Administrator | ✅ |
| 5 | Homepage on real CMS data — v0 sections rendered from the published Homepage; `HOMEPAGE_SOURCE` switched to `homePage` in a separate, reviewed commit. No Homepage is published yet, so `/` shows the fallback: CMS-rendered production acceptance is pending a reviewed publication | 🔄 |
| 6 | Secure draft preview — same-route Next.js Draft Mode, POST-only entry from a Studio action with personal one-hour secrets, signed one-hour sessions, server-only Viewer-token client; Homepage and Store drafts only (`architecture.md` → "Draft preview (PR 6)"). Implemented on `feat/draft-preview`; positive integration test passed on the `development` dataset (2026-12-29); pending: merge, configuration and owner acceptance on the stable deployment (`hosting.md` → "Draft preview (PR 6)") | 🔄 |
| — | **Owner editorial onboarding** — after PR 6 (combines the former stages 1 "edit drafts" and 2 "preview drafts on staging"). Draft preparation may start before it (decided 2026-12-25); publication stays subject to review. Acceptance and status: `hosting.md` → "Owner access" | ⬜ |
| 7 | Shared Footer (needs visual approval) | ⬜ |
| 8 | Stores & Contact + contact form delivery | ⬜ |
| — | **Continuous Integration** — GitHub Actions verification on pull requests (separate engineering task, see below) | ⬜ |
| 9 | Launch-readiness review — includes the draft-preview security gate before deployment protection is removed (`hosting.md` → "PR 9 security gate") | ⬜ |

Verification record: PR 2 (HEAD `884c23b`), independent maintainer verification on
2026-12-23 (`rules.md` → "Pre-merge Verification"): `npm test` 86 passed, 0 failed,
0 skipped, 6.48 s. A point-in-time record, not a fixed expectation: counts change as tests
are added.

Immediate goal: PRs 5–6 and owner editorial onboarding. PRs 1–4 are merged: the owner can
prepare Homepage and Store drafts; publishing stays subject to review.
Deferred: merchandise taxonomy, variations/SKUs, inventory, collection relationship
migrations, merchandise-dependent Homepage sections, full Collection and Product pages.

### Continuous Integration (engineering milestone, before public launch)

A separate engineering task, not part of a feature PR: a GitHub Actions workflow that runs
the pre-merge verification (`rules.md` → "Pre-merge Verification") on every pull request.

- ⬜ Reproducible Node.js environment, taken from `.nvmrc` and consistent with
  `engines.node` in `package.json`
- ⬜ Deterministic dependency installation with `npm ci` (lockfile only)
- ⬜ Regression tests (`npm test`), TypeScript check (`npx tsc --noEmit`) and production build
  (`npm run build`) on pull requests
- ⬜ Secure environment handling: only the public `NEXT_PUBLIC_SANITY_*` values the build
  needs; no tokens, API keys or production credentials it does not need; `SITE_INDEXING`
  unset
- ⬜ Required passing status checks before merging into `main` (branch protection)
- ⬜ Verification only: the workflow never writes to the CMS dataset and never deploys
  (Vercel deployments stay with the Vercel Git integration)
- ⬜ Add a lint step once ESLint exists (see "Design System" list)
- ⬜ Automated browser smoke test: load `/` (CMS fixtures in a dev-mode job and the
  production build) and `/contact` at mobile and desktop widths, cold and warm, and fail on
  any console error, in particular React hydration errors ("Minified React error
  #418/#423/#425" in production, "Hydration failed" in development). Automates the manual
  hydration check in the protected preview acceptance (`hosting.md`). Background: a
  dev-only hydration mismatch seen right after a cold `next dev` start was not
  reproducible in 81 production loads (diagnostic of 2026-12-25).

Maintainer reproduction of results stays part of the merge process.

---

## Phase 1 — Core Content Routes

Goal: all core pages implemented and fully driven by Sanity content —
a complete, polished brand site ready for public launch.

| Page       | Route                 | Status |
| ---------- | --------------------- | ------ |
| Homepage   | `/`                   | ✅     |
| Collection | `/collections/[slug]` | ✅     |
| Product    | `/products/[slug]`    | ✅     |
| About      | `/about`              | ✅     |
| Contact    | `/contact`            | ✅     |
| Collections index | `/collections` | ✅ (v0 design, 2026-10-21) |

### Known TODOs (deferred from earlier pages)

- ⬜ Product gallery interaction (thumbnail swap)
  — requires a small `use client` island; noted in `products/[slug]/page.tsx`
- ⬜ Product page: add `weightUnit` field to dimensions schema
  — weight currently renders without a unit
- ⬜ Contact page: replace `<div>` groups in `ContactSection.tsx` with semantic `<ul>`/`<li>` lists
  — noted in component; improves accessibility and document structure
- ⬜ Set `RESEND_API_KEY` in `.env.local` and Vercel environment variables
  — required for inquiry form to deliver emails in production
- ⬜ Set `RESEND_FROM_ADDRESS` in `.env.local` and Vercel environment variables
  — must be a verified sending address on a confirmed Resend domain; noted with TODO in `app/(site)/contact/actions.ts`
- ⬜ Contact action constructs `new Resend()` at module scope, which throws when
  `RESEND_API_KEY` is unset; submissions then fail with an unhandled error instead of the
  friendly message (fails closed, no email sent). Fix with the PR 8 delivery work.
- ⬜ **Duplicate element IDs from inlined logo SVGs** (technical debt, recorded 2026-12-25;
  pre-existing, not introduced by PR 5). The exported logo variants in `components/icons/`
  keep Inkscape's element IDs (`svg1`, `defs1`, `layer-MC0`, `path37`–`path39`, and
  `path1`… in the boxed variant), and SVGR inlines them unchanged (`svgo: false` in
  `next.config.ts`, to keep the logo's origin transform intact). Every `<Logo>` on a page
  therefore repeats the same IDs: Navbar and Footer on every route, plus the brand
  statement seal and image placeholders (`Media`) on the Homepage. Duplicate IDs are
  invalid HTML and can confuse assistive technology and `getElementById`. No element in
  these files references an ID (no `url(#…)` or `href="#…"`), so they are inert and can be
  removed. Fix: strip the `id` attributes from the four exported SVGs (or have the export
  script omit them) and add a test that no SVG in `components/icons/` contains `id=`;
  verify the rendered logos are unchanged.

### Studio refinements (observed 2026-12-17, PR 2 verification; deferred)

Recorded during the post-migration Studio checks. Not in PR 2 scope; schedule before or
with owner onboarding.

- ⬜ **Unpublish discoverability** — in Sanity 5 the Unpublish action appears only in the
  Published view (Published chip or perspective), not in the default Drafts view. Cover it
  in owner onboarding material; consider a custom placement if the owner finds it confusing.
- 🔄 **Validation errors on migrated content** — the Homepage and About errors (an empty
  default CTA) are resolved by PR 4's optional-CTA rules without changing any data (verified
  offline against the post-cutover backup). **Remaining:** the Navigation draft has a menu
  item without a label (`mainNav[].label` required) — an editorial onboarding blocker.
- ✅ **Document titles showed raw data** (e.g. "mainNav: [{link: …}]") — fixed in PR 2:
  all six singletons use fixed Vietnamese preview titles (`SINGLETON_TITLES`).
- ✅ **Comments disabled** in PR 2 (paid Sanity feature, not needed).
- 🔄 **Vietnamese field labels, descriptions, placeholders and editable starter content** —
  Store (PR 3) and Homepage plus the shared objects (PR 4) done; older Site Settings,
  Contact, Navigation, About and merchandise labels remain.
- ⬜ **Tasks** ("Create new task" in the document menu) are still enabled; decide whether
  to hide them with the PR 3–4 Studio work.
- ⬜ **"Paste document" on singletons** — the header menu can overwrite a singleton's content
  with a copied document (History can restore it). Decide whether to hide it for singletons.
- ✅ **Safeguard: "Discard changes" on draft-only singletons** (observed 2026-12-23, Gate 1
  Studio check) — **implemented in PR 4 and accepted 2026-12-24** (read-only checks on
  production, write-based lifecycle in the `development` dataset; `hosting.md` → "Owner
  access"); the standing rule described below was retired then. Repeat the checks after
  every Sanity upgrade. Original observation: Homepage, Navigation and Our Story exist only as canonical drafts, so the
  footer's "Discard changes" deletes the only copy (recoverable only from History or a
  backup). **Must be addressed before owner editing begins**: hide or guard the action for
  singletons without a published version, or publish valid versions first. The freeze
  ended on 2026-12-23; until the safeguard exists, the standing rule is that nobody uses
  it on these singletons (`hosting.md` → "Editorial freeze").
- ⬜ **"Untitled" for unpublished singletons** (observed 2026-12-23, step 7) — in the
  Published view, a singleton without a published version shows as "Untitled" instead of
  its fixed Vietnamese title. Decide whether to address it in the Studio; cover it in
  owner onboarding either way.

### Tooling refinements

- ⬜ **`contentHash` must ignore Sanity system metadata** (observed 2026-12-23, step 7) —
  Studio publishes add `_system` (e.g. `_system.base`, the revision a draft was based on)
  to documents. `contentHash` in `scripts/sanity/singletonMigration.ts` excludes only
  `_id`, `_rev`, `_createdAt` and `_updatedAt`, so two documents with identical content
  hash differently when one carries `_system`. Exclude `_system` from content
  comparisons. Required regression tests (`scripts/sanity/singletonMigration.test.ts`):
  - identical content with and without `_system` (and with different `_system` values)
    hashes the same;
  - a change to any content field, nested value, array order or array item `_key` still
    changes the hash;
  - `_type` remains part of the comparison;
  - the planner's "already copied" detection treats a canonical copy that differs from its
    source only by `_system` as already copied, not as a conflict;
  - fingerprints are unchanged for documents without `_system` (existing tests keep
    passing).
- ✅ **Contact Email field description** — corrected in PR 3 (public display email, not the
  intended form recipient; delivery moves server-side in PR 8).
- ⬜ **Stores and contact cutovers** (after PR 3, each a reviewed code change): owner enters
  and confirms stores and site-wide contact details during onboarding, then
  `LOCATIONS_SOURCE` → `stores` (Homepage store links already use `storeHref()` and
  `storeLinkTargets()` since PR 5, so they follow without a Homepage change; a future Footer
  store list must do the same) and
  `BUSINESS_CONTACT_SOURCE` → `siteSettings`; later retire the Contact page's legacy fields
  after verification (dataset writes need separate approval).
- ⬜ **Studio labels for Site Settings and Contact Page** — the new PR 3 fields are
  Vietnamese; the older fields there still have English labels.

### Design System (Pre-Launch)

Finalize the visual system before launch. Spec fully approved in `docs/project/design-system.md`. Implementation is the current active task.

Spec covers: typography (Playfair Display + Be Vietnam Pro), semantic color tokens, bamboo canvas + editorial panel system, spacing rhythm, image presentation, and responsive behavior.

- ✅ Design system spec approved
- ✅ Tailwind v4 `@theme` token implementation (global CSS)
- ✅ Google Fonts loaded (Playfair Display + Be Vietnam Pro)
- ✅ Canvas background applied (`Canvas` primitive + body baseline)
- ✅ Editorial panel primitive implemented (`EditorialPanel`)
- ✅ Logo asset pipeline — 4 variants generated from 35-tile designer source strip
- ✅ Footer migrated to canvas tokens
- ✅ Logo sizing and Navbar refinement (h-18, tight viewBox, border removed, full-width anchoring)
- ✅ ContactSection migrated to EditorialPanel + semantic tokens
v0 design direction approved 2026-10-21; v0 design phase completed 2026-12-04 (final reference: `v0-import/final-design-2026-12-04/`, gitignored, read-only).
See the Migration Status table in `docs/project/design-system.md` and the implementation order, confirmed decisions and pending business-owner decisions in `docs/project/v0-design-handoff.md`.

- ✅ v0 design system tokens added (fluid type, layout rhythm, motion, focus) — additive only
- ✅ Collections index `/collections` built to v0 design (`collectionsPage` singleton + fallbacks)
- ⬜ Homepage rebuilt to v0 design (v0 sections: hero, story teaser, featured collection, craft process, brand statement, stores)
- ✅ Navbar migrated to v0 header + "Site page" CMS link type _(PR #10, production variant retained)_
- ⬜ Our Story rebuilt to v0 design at `/our-story` (approved future canonical route; currently live at `/about`), with a permanent redirect from `/about`; keeps the `aboutPage` document type
- ⬜ Shared Sanity store documents consumed by Homepage, Contact and Footer _(schema draft only until store details are confirmed)_
- ⬜ Mobile audit fixes — see `v0-design-handoff.md` (section spacing below `md` is live on `/collections`)
- ⬜ Footer migrated to v0 deep bamboo footer _(needs explicit approval)_
- ⬜ Flip `body`/`Canvas` ground to paper once pages are migrated
- ⬜ Contact, Collection detail, Product migrated to v0 / paper ground _(designed; Product and Collection detail blocked on pending merchandise decisions)_
- ⬜ Fix unlayered `a { color: inherit }` in `globals.css` — it overrides every `text-*` utility on links (e.g. Contact `hover:text-bamboo-main` never applies). Moving it into `@layer base` will change link colors on existing pages, so do it with the Footer migration or the paper-ground flip (the Navbar works around it with `::after` underlines).
- ⬜ Add ESLint (no lint config or script exists; `next build` no longer lints in Next 16)
- ⬜ Collections ordering — currently `_createdAt asc`; add an orderable field if editors need control
- ⬜ Remaining components migrated to semantic tokens _(follows layout build-out)_
- ⬜ Canvas organic texture applied (technique TBD — see `docs/project/design-system.md`)
- ⬜ Responsive refinements validated
- ⬜ Section spacing consistency pass

The primary goal of the first launch is brand presentation and storytelling,
not transaction volume.

---

## Phase 2 — Inquiry & Localization

Goal: enable customers to inquire about products; support Vietnamese audience.

- ⬜ Inquiry flow from product pages (CTA → contact)
- ⬜ Product-specific inquiry context (product name/image passed to form)
- ⬜ Vietnamese language version
- ⬜ Currency display switcher (VND / USD)

---

## Phase 3 — E-commerce

Goal: full purchasing capability.

- ⬜ Checkout integration (platform TBD)
- ⬜ Domestic payment methods
- ⬜ International shipping support
- ⬜ Cart / order management

---

## Icebox — Unscheduled

Ideas noted but not yet prioritized.

- ⬜ `@sanity/image-url` with hotspot/crop support
  — unblock once professional photography arrives
- ⬜ `revalidateTag` webhook for on-demand ISR
- ⬜ `components/ui/` — shared UI atoms (buttons, badges)
- ⬜ `components/portableText/` — custom PortableText renderers
- ⬜ Product search
- ⬜ Responsive image optimization
