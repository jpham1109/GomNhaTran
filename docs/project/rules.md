# Rules

> Behavioral constraints for Claude. Coding conventions, patterns, and decisions made for this project.

---

## Data Layer

- All CMS data must flow through named query functions in `lib/sanity/queries.ts`.
- Never call `sanityFetch` or the Sanity client directly from components or routes.
- Routes and layouts call query functions directly. Section components should receive data via props from their parent.
- Never import types from `sanity` or `@sanity/types` in the UI layer. Always use `lib/sanity/types.ts`.
- Types in `types.ts` reflect **query output shapes** — images are resolved `{ url, alt, caption }`, slugs are unwrapped to plain `string`, references are dereferenced inline.
- Query functions should be wrapped with React `cache()` to deduplicate requests within a render. Follow the existing pattern in `queries.ts`.

---

## Links

- Always use `SmartLink` for any CMS-sourced link. Never render a raw `<a>` tag for CMS content.
- `SmartLink` handles three states automatically: internal (`<Link>`), external (`<a rel="noopener noreferrer">`), broken (`<span>`).
- External URLs are sanitized via `getSafeHref`. The allowlist is `http:`, `https:`, `mailto:`, `tel:`. Everything else returns `'#'`.
- When adding a new linkable document type, update `ROUTE_MAP` in `resolveLink.ts`, the `SanityInternalRef._type` union in `types.ts`, and its entry in `lib/links/navigationPolicy.ts` (TypeScript enforces the last).
- Navigation (CMS and fallback) only shows destinations allowed by `lib/links/navigationPolicy.ts`: `always`, `whenPublished` (routes that 404 without their document) or `hidden` (product decision). Never link to a page that is unavailable or not ready to show.
- External URLs on GNT's own hosts (`FIRST_PARTY_HOSTS` in `navigationPolicy.ts`, apex and subdomains) are never shown in navigation, so hidden routes can't be reached around the policy. Site pages use the Internal page or Site page link types. Add a host there when the site gains a domain.
- When adding a fixed site destination (a route with no document of its own), add it to `SITE_PAGES` in `lib/links/sitePages.ts` **and** give it an entry in `SITE_PAGE_POLICY` in `lib/links/navigationPolicy.ts` (TypeScript enforces this).
- Run `npm run test:navigation` after changing navigation policy, link resolution or link types.
- Hardcoded fallback links are written as `SanityLink` objects so they go through the same resolver as CMS links (see `FALLBACK_NAV` in `Navbar.tsx`).

---

## Components

### Sections

Sections should remain layout-focused and predictable.

- One section component corresponds to one CMS section slot.
- Accept a single typed prop from the data layer. Never fetch data inside a section.
- Sections should not perform complex data transformations.
- Sections should not depend on other sections.
- Sections may compose primitives and cards.
- Each section renders its own container (`mx-auto max-w-7xl px-4 md:px-8`) unless intentionally full-bleed.

### Naming

- Section components: `<Name>Section` (e.g. `HeroSection`, `ProcessSection`)
- Card components: `<Name>Card` (e.g. `ProductCard`, `CollectionCard`)
- Renderer/display components: `<Name>Renderer` or `<Name>Display`

### Server vs Client

- All components are React Server Components by default.
- Only add `use client` when interactivity or browser APIs are genuinely required.
- Keep client islands small and leaf-level.

---

## Routes

Routes in `app/` must stay lightweight. They may:

- Call named query functions
- Assemble page sections
- Export `generateMetadata`

Routes must not contain complex data-shaping logic or duplicate presentation logic already handled by sections.

---

## Metadata

- Fallback priority: `page seo → site defaultSeo → siteTitle → undefined`
- In metadata fallbacks, use `||` instead of `??`. Sanity string fields return `""` for blank editor input, which `??` does not catch.
- Always call `.trim()` on string fallbacks. Whitespace-only values are treated as missing.
- OG image fallback order: `page seo.ogImage → page-specific fallback (hero, first product image) → omit`
- `generateMetadata` stays in the route file that owns the content. Do not centralize it in shared components.
- Shared metadata utilities in `lib/` are allowed for normalization and fallback assembly, as long as each route keeps its own `generateMetadata()` and declares its route-specific fallback inputs locally.
- The shared utility is `lib/seo/buildMetadata.ts` — use it in all routes.

---

## Sanity Schema

- Schema registration order in `schemas/index.ts`: primitives → links/nav → section objects → documents.
- Sanity stores structured content only. No HTML, no styling, no layout logic in CMS fields.
- Prefer semantic field names, reusable object types, and structured fields over rich text where possible.
- Pages have defined section slots. Editors do not assemble pages freely.
- Singleton page types live at a canonical document ID equal to their type name (`lib/sanity/singletons.ts`). Queries select singletons by that ID (`*[_id == "contactPage" && _type == "contactPage"][0]`), never by type alone, so a legacy or duplicate document can't stand in for an unpublished page. New singletons go in the registry, the Studio structure (`sanity/structure.ts`) and get a canonical-ID query.
- Studio controls (no create/duplicate/delete for singletons) guide editors; they are not data-level uniqueness.
- Studio structure labels are Vietnamese; unreleased content sits under "Đang phát triển".
- Dataset scripts run with the CLI login (`--with-user-token`), the raw perspective and no CDN, print IDs/revisions/field names only, and default to a dry run. Back up before any write (`docs/project/hosting.md`).
- Stores: read only through `getStores()`; never query `_type == "store"` elsewhere. Keep
  eligibility, order and privacy rules in `lib/stores/` (shared by the Studio and the
  site); Studio validation alone is not a security boundary, so site code treats store data
  as possibly malformed and fails closed. Store links go through `storeHref()` with
  `storeLinkTargets()` (never a hand-built `#store-` link).
- Homepage sections: no page builder; optional sections warn (never block) while incomplete,
  using `lib/home/sections.ts` for both Studio validation and rendering. Nested fields of
  optional sections carry no "required" rules. The route reads the `homePage` document only
  through `HOMEPAGE_SOURCE` (`lib/home/homepageSource.ts`; `homePage` since the PR 5
  cutover), changed only by a reviewed code change, and only the published perspective.
  A section renders when its state is `complete`; its CTA renders only through
  `renderableCta()`, and an unavailable or disallowed CTA drops only the button, never the
  section. The page and its metadata both use `resolveHomepage()` (`lib/home/homepage.ts`),
  which stays free of fetching and draft-mode logic; a query projects only what renders
  (legacy fields are never projected).
- Hidden or read-only Studio fields are never a runtime safeguard: rendering code decides
  what is shown. Inactive legacy fields keep their values and carry no rules.
- The dataset is public: anything published is readable through the API even if the site
  never renders it. Never put confidential information in a published document.
- Never publish placeholder business information. Store and contact variants are previewed
  with development fixtures (`lib/dev/`), not with dataset content.
- Moving a page's data to a new source uses an explicit switch (e.g.
  `lib/contact/contentSources.ts`), changed by a reviewed cutover, with no automatic
  fallback to the legacy source.
- Run `npm test` after changing queries, singletons, stores or migration tooling.

---

## Portable Text

- Use Portable Text for editorial body content only — not for page layout or structured data.
- The `PortableTextRenderer` component wraps output in `<div className={className}>`. Apply typography styles at the container level (`prose prose-stone`).
- Malformed link annotations degrade gracefully — children render without the link wrapper.

---

## Layout & Spacing

- Standard page container: `mx-auto max-w-7xl px-4 md:px-8`
- Standard section vertical rhythm: `py-16`
- Follow the shared container and spacing rhythm unless a full-bleed treatment is intentional.

---

## Design

The design system is fully specified in `docs/project/design-system.md`. That file is the source of truth for all visual decisions. Read it before touching any styling.

- Use semantic CSS custom property tokens — not raw Tailwind stone utilities — in all app-facing components. See the token list in `docs/project/design-system.md`.
- Key replacements: `--color-panel` replaces `stone-50`, `--color-text-primary` replaces `stone-900`, `--color-image-placeholder` replaces `stone-100`.
- Do not introduce new colors outside the approved palette without discussion.
- Supporting accent colors (`--color-brick`, `--color-clay`, `--color-wood`, `--color-celadon`) are for details and emphasis only — never large surfaces.
- `--bamboo-light` (`#8FA35B`) must not be used for text — contrast is insufficient against panel surfaces.
- The visual tone should be calm, editorial, craft-focused, and minimal — not e-commerce.

---

## Tailwind Class Order

Prefer this general Tailwind class order for readability:

```
Layout → Flex/Grid → Spacing → Sizing → Typography → Background/Color → Border → Effects → Transitions → State
```

Example:

```tsx
// Layout → Flex/Grid → Spacing → Sizing → Typography → Background/Color → Border → Effects → Transitions → State
<div className="relative flex flex-col gap-4 p-8 w-full max-w-md text-sm font-medium text-stone-900 bg-stone-50 rounded-lg shadow-sm transition-colors hover:bg-stone-100" />
```

State variants (`hover:`, `focus:`, `disabled:`, responsive breakpoints) come last and mirror the same internal order.

---

## Images

Images should be resolved in GROQ queries to `{ url, alt, caption }`. Do not pass raw Sanity asset references into UI components.

---

### Data Flow

Data fetching happens at the route or layout level.

Routes call named query functions in `lib/sanity/queries.ts`.
Query functions call `sanityFetch` in `lib/sanity/client.ts` to query Sanity CMS.

UI components receive typed data via props and must never fetch CMS data
directly.

---

## Git Branches

Branch names follow a prefix convention based on the nature of the work:

| Prefix    | Used for                                      |
| --------- | --------------------------------------------- |
| `feat/`   | New product features                          |
| `fix/`    | Bug fixes                                     |
| `design/` | Visual system and design implementation       |
| `docs/`   | Documentation only                            |

Examples: `feat/contact-page`, `fix/metadata-fallbacks`, `design/site-foundation`, `docs/readme-update-phase-1`

---

## Pre-merge Verification

Before a pull request is merged into `main`, the maintainer reproduces its checks locally,
independently of results reported by Claude, a reviewer or a tool. Automated results count
only once they have been reproduced. Run from the repository root:

| Step | Command | What it proves |
| ---- | ------- | -------------- |
| 1 | `nvm use` | Runs the Node.js version in `.nvmrc` (must match `engines.node` in `package.json`; `npm run build` refuses any other major version) |
| 2 | `npm ci` | Clean, deterministic install exactly from `package-lock.json`. Use it when a clean dependency installation is required: after dependency or lockfile changes, after switching Node.js versions, or when `node_modules` is in doubt. Unlike `npm install`, it never changes the lockfile |
| 3 | `npm test` | Regression tests: behaviour of the policies, queries, Studio guards and migration tooling |
| 4 | `npx tsc --noEmit` | Type correctness across the whole project, including files no test imports |
| 5 | `npm run build` | The production build compiles, prerenders and type-checks as it will on Vercel |

The checks are complementary, not interchangeable: passing tests do not prove the project
type-checks or builds, and a successful build does not exercise the tests.

Build environment: `.env.local` with `NEXT_PUBLIC_SANITY_PROJECT_ID` and
`NEXT_PUBLIC_SANITY_DATASET` only. No token is needed (draft preview stays off without
`GNT_DRAFT_PREVIEW_ENABLED` and `SANITY_API_READ_TOKEN`), and `SITE_INDEXING` stays unset
(noindex by default; `docs/project/hosting.md` → "Search indexing"). Prerendering reads
published content from the dataset; it never writes. While the dev server is running,
build in a separate worktree so `.next` is not shared.

Report results as counted (tests passed, failed and skipped, plus duration). Test counts
change as tests are added or removed; compare against the pull request, not a fixed number.
Continuous Integration will automate these checks (`roadmap.md` → "Continuous Integration");
it does not replace the maintainer's review.

---

## Review Screenshots

- Copy browser-tool screenshots into `review-screenshots/<branch-name>/`, with `/` in the
  branch name replaced by `-` (e.g. `review-screenshots/fix-link-safety-responsive/`).
  Browser-tool temp folders are cleared, so never hand over temp paths alone.
- Name files by page, viewport and state: `<page>-<width>-<before|after>[-<detail>].<ext>`,
  e.g. `home-1440-after.jpg`, `collections-390-before-spacing.jpg`.
- When handing over, give the absolute folder path and a ready-to-run macOS command:
  `open "/absolute/path/review-screenshots/<branch-name>"`.
- `review-screenshots/` is gitignored; screenshots are never committed.

---

## General

- Do not over-engineer. Only make changes that are directly requested or clearly necessary.
- Avoid defensive code for impossible states. Trust validated inputs and framework guarantees unless there is a clear failure path.
- Do not add docstrings, comments, or type annotations to code you did not change.
- Do not create helpers or abstractions for one-time operations.
