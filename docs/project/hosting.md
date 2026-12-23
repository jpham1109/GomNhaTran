# Hosting and dataset operations runbook

> Sanity project `lbkb7v6e`, dataset `production` (the only dataset; **public**: published
> documents can be read by anyone through the API, drafts cannot). Commands run from the
> repository root; `sanity.cli.ts` reads the project and dataset from `.env.local`.

Status (2026-12-22): dataset sections complete; singleton migration applied and verified
(2026-12-17); privacy remediation applied and verified (2026-12-22, "Dataset privacy"
below). Protected Vercel staging is configured (PR 2 Step 3); its acceptance checks and the
remaining cutover gates are open (see "Vercel staging" below).

---

## Ground rules

- Always confirm the target first: `npx sanity debug` → "Project config" must show
  `lbkb7v6e` / `production`.
- Back up before any write to the dataset.
- Dataset scripts use the CLI login (`npx sanity login`, then `--with-user-token`): no API
  token is created, stored, printed or committed.
- Scripts default to a dry run and print IDs, revisions, field names and content hashes
  only, never field values.
- No permanent deletion without explicit approval from the project owner.
- `backups/` is gitignored; backups can contain unpublished drafts and must never be
  committed or shared.

---

## Backups

```sh
npx sanity dataset export production backups/production-YYYY-MM-DD.tar.gz
shasum -a 256 backups/production-YYYY-MM-DD.tar.gz > backups/production-YYYY-MM-DD.tar.gz.sha256
```

The export includes drafts and assets by default (do not pass `--no-drafts` or
`--no-assets`). Verify every backup:

1. `gzip -t <archive>` passes and the checksum matches.
2. The export finished without warnings (assets failing with 401/403/404 are silently
   skipped; a warning means an asset is missing from the archive).
3. `tar -tzf <archive>` lists `data.ndjson`, `assets.json` and one file per asset.
4. Document count and revisions in `data.ndjson` match `npm run -s sanity:inspect`
   (published, drafts and release versions).
5. `system.group` / `system.retention` documents are not exported by design; they are
   managed by Sanity and not needed for a restore.

| Backup | Taken | Content |
| ------ | ----- | ------- |
| `production-2026-12-16.tar.gz` | 2026-12-16, before PR 2 | 4 documents (3 drafts, 1 published), 2 image assets; SHA-256 `ce70320a…` |
| `production-2026-12-17-pre-apply.tar.gz` | 2026-12-17, immediately before the singleton migration | Same 4 documents and revisions, 2 image assets; SHA-256 `6cfb9074…` |
| `production-2026-12-22-pre-privacy.tar.gz` | 2026-12-22, immediately before the privacy remediation | 8 documents (6 drafts, 2 published: the 4 legacy documents and the 4 canonical copies, revisions as after the migration), 2 image assets; SHA-256 `86364394…`. Contains the personal contact details being removed: keep it local and delete it once it is no longer needed for recovery |

---

## Restoring from a backup

`dataset import --replace` overwrites documents whose IDs are in the archive. It does
**not** remove documents created after the backup, and it does not restore documents
deleted from the archive's ID set unless they are in the archive.

1. **Stop editing.** Ask editors to pause; note the time.
2. **Back up the current state first** (it is the only copy of anything created since the
   old backup).
3. **Identify documents created after the backup.** Compare IDs in the current backup's
   `data.ndjson` with the old one's:

   ```sh
   tar -xzOf backups/OLD.tar.gz '*/data.ndjson'  | node -e 'require("readline").createInterface({input:process.stdin}).on("line",l=>console.log(JSON.parse(l)._id))' | sort > /tmp/old-ids
   tar -xzOf backups/CURRENT.tar.gz '*/data.ndjson' | node -e 'require("readline").createInterface({input:process.stdin}).on("line",l=>console.log(JSON.parse(l)._id))' | sort > /tmp/current-ids
   comm -13 /tmp/old-ids /tmp/current-ids   # created after the old backup
   comm -23 /tmp/old-ids /tmp/current-ids   # deleted after the old backup (restored by import)
   ```

4. **Decide each post-backup document individually**: keep it (most cases, e.g. the
   canonical singleton copies), or list it for deletion and get explicit approval. Check
   whether anything references it before deleting (`npm run -s sanity:inspect` lists all
   references); a strong reference blocks deletion.
5. **Import:** `npx sanity dataset import backups/OLD.tar.gz production --replace`.
   Optionally rehearse first by importing into a separate dataset (creating a dataset
   needs approval; the free plan limits dataset count).
6. **Verify by content and references, not only IDs.** Revisions change on import, so
   matching IDs alone proves little:
   - `npm run -s sanity:inspect` shows the expected document set (published, drafts) and
     every reference resolves (no `MISSING` entries in "All references").
   - For documents that should be back to their backed-up state, compare content with
     the archive: export again and compare each document's content without system
     fields (`_rev`, `_createdAt`, `_updatedAt`), e.g. with the `contentHash` helper in
     `scripts/sanity/singletonMigration.ts`.
   - Asset references resolve and images render in the Studio.
   - The site and Studio show the expected pages (allow for cache propagation, below).

---

## Singleton migration and cutover (PR 2)

Singleton pages move from random IDs to canonical IDs equal to their type name
(`lib/sanity/singletons.ts`). The application change (canonical-ID queries) and the
dataset change (copying documents) are deployed separately and **in this order**:

1. **Implement** the singleton structure, migration tooling and canonical-ID queries
   (PR 2 branch). Do not deploy or merge to a deployed branch yet: canonical-only queries
   against an unmigrated dataset make `/contact` 404 and hide it from navigation.
2. **Dry run** and review its output:
   `npm run -s sanity:migrate-singletons` → prints the plan and its fingerprint.
3. **Approval** of the reviewed plan, identified by its fingerprint, for `--apply`.
4. **Freeze, back up, copy and verify.** Start the editorial freeze (below), take and
   verify a fresh backup, then run
   `npm run -s sanity:migrate-singletons -- --apply --freeze-confirmed --plan <fingerprint>`.
   The script recomputes the plan and refuses to write unless the fingerprint matches,
   writes all copies in one transaction, then verifies (below). Confirm in the Studio that
   each singleton opens the copied content.
5. **Deploy and verify, in three gates** (only after step 4 is verified):
   1. **Branch Preview:** push the updated PR 2 branch; verify its protected Preview
      deployment against the acceptance checklist ("Vercel staging" below).
   2. **Merge approval:** explicit approval to merge PR 2 into `main`.
   3. **Stable deployment from `main`:** verify the protected Production deployment built
      from `main` at `https://gom-nha-tran.vercel.app`.

   The first deployment (2026-12-17, from the feature branch at `2eaf04b`, classified as
   Production) predates the Step 3 safeguards and does not count towards these gates.
6. **Privacy remediation, then legacy deletion:** resolve the personal contact details in
   published documents first ("Dataset privacy" below; done 2026-12-22). Then reconcile
   references (below),
   request separate approval listing each legacy ID, back up, and delete.
7. **Lifecycle verification:** publish, unpublish and republish Stores & Contact on
   staging; navigation and `/contact` follow the canonical document (allow for cache
   propagation, below), and no legacy document is ever shown. Never republish personal
   contact details.

Status: steps 1–4 done (2026-12-17, transaction `IiXVqei5DwAI6fIyN6bO4Q`); the privacy
remediation part of step 6 done early, as an approved exception to the freeze (2026-12-22,
transaction `pAnNBUwg6fxVQ7jmzBtXWh`); step 5 open.

**Revisions after the migration record.** The migration verification above (2026-12-17)
remains the record of the migration: the `contactPage` copy was created at revision
`IiXVqei5DwAI6fIyN6bO4Q` from legacy `e50979a7-9610-49d3-9de8-baba4500db29` at revision
`rddFxC9weyoCmioSep8fH7`. Both documents were then changed intentionally by the approved
privacy remediation and are now at revision `pAnNBUwg6fxVQ7jmzBtXWh`, still with identical
content (the dry run reports the contact page as "already copied"). The post-remediation
dry run fingerprint `5858ef0c9ee2d966` only describes that state; it authorises nothing.

The editorial freeze lasts from the final dry run (step 4) through cutover verification
(step 5) and privacy remediation, legacy reconciliation and deletion (step 6); it ends when
step 7 begins, because lifecycle verification is itself a controlled edit. During steps
5–6 the only permitted writes are individually approved ones (privacy remediation,
reference reassignments, legacy deletion). Owner onboarding starts only after steps 5–7
are verified.

The migration never creates `siteSettings` or `collectionsPage` (no source documents):
open them in the Studio and the first edit creates the canonical draft.

There is no legacy fallback in the queries by design: a fallback to "the first document
of the type" would resurrect a legacy published document after the canonical one is
unpublished.

### Editorial freeze

Nobody edits, publishes or unpublishes in the Studio, and no other script or import runs
against the dataset, from the final dry run until the cutover deploy is verified and the
legacy documents are reconciled and deleted (steps 4–6). During steps 5–6 the only
permitted writes are individually approved ones: privacy remediation, reference
reassignments and the legacy deletion. The project currently has one member, so the freeze means the operator alone works in the
dataset; with more editors, tell them before starting and after finishing. `--apply`
refuses to run without `--freeze-confirmed`.

### What the fingerprint authorises

The fingerprint is a hash of the target project and dataset, the planned operations
(source IDs and revisions, destination IDs, content hashes of the copies), every relevant
document's ID, revision and type, and the reference findings. Approving a fingerprint
approves exactly that plan against exactly that dataset: running against another
project or dataset, or after any relevant edit, produces a different fingerprint and
`--apply` writes nothing. A changed plan needs a new dry run and a new approval.

### Concurrency guarantees

- **Destination collisions are prevented.** Copies use `create`, which fails (and fails
  the whole transaction) if a document already exists at a canonical ID, so nothing
  written concurrently at a canonical ID can be overwritten.
- **Source changes are detected, not prevented.** Legacy documents are not locked (and
  are never modified to implement a lock). The plan is rechecked immediately before the
  commit; an edit in the short window between that recheck and the commit is caught by
  verification, which requires every source to still have its reviewed revision. The
  editorial freeze is what keeps that window empty.

### Verification

After the commit the script takes a fresh snapshot and checks that each copy exists with
the planned type and content, each source still has its reviewed revision and content,
and a rerun of the planner finds 0 creates and 0 blocking issues.

### Recovery after a failed verification

The transaction is atomic: either every copy was written or none was. If it committed but
verification failed:

1. **Keep the freeze. Do not deploy** the canonical-ID queries. The live site is
   unaffected (it still reads the legacy documents until the deploy).
2. **Nothing is deleted or rolled back automatically.** Record the failures printed by
   the script and the transaction ID.
3. Diagnose with `npm run -s sanity:inspect` and the dry run:
   - *Source revision changed:* a source was edited during the migration. Compare the
     source with its copy (the Studio's History shows the edit). Decide which content is
     correct; bring the canonical copy up to date in the Studio, or, with approval,
     delete the canonical copy and rerun the migration from a new dry run.
   - *Copy missing or different:* inspect the transaction in the Studio History; do not
     re-run `--apply` until the dry run is clean.
   - *Rerun still blocked:* resolve the reported conflict first.
4. Any deletion of a canonical copy needs explicit approval and a backup first. The
   pre-migration backup restores the legacy state if needed (see "Restoring from a
   backup"; canonical copies are documents created after that backup).

### Reference reconciliation before legacy deletion

The migration copies references unchanged and never rewrites them. Before deleting any
legacy document:

1. Run `npm run -s sanity:inspect` and the dry run; list every reference to a legacy ID:
   from other documents ("References to legacy IDs from other documents") and from the
   canonical copies ("… inside planned copies", e.g. a navigation draft linking to the
   legacy contact page).
2. Reassign each to the canonical ID in the Studio (re-select the page in the link
   field), and publish where the referencing document is published.
3. Rerun the inspection until no reference points at a legacy ID. Strong references
   block deletion; weak ones would silently dangle, so both are reconciled.
4. Then request deletion approval, back up, and delete.

On 2026-12-16 there were no references to any legacy singleton ID.

### Cache propagation (60 s revalidation)

`CMS_REVALIDATE_SECONDS = 60` is the time after which a cached page becomes stale, not a
guarantee that changes appear within 60 seconds:

- Pages are regenerated in the background on the first request *after* they become
  stale; that request still receives the old page, a later one gets the new page.
- Each route (and its navigation) is cached separately, so pages update independently.
- In production the Sanity client reads through the Sanity API CDN, which adds its own
  short propagation delay after publishing.

When verifying a publish or unpublish, allow a few minutes and reload each page more than
once before concluding it failed. On-demand revalidation (webhook) can tighten this later.

---

## Vercel staging, access and launch

### Configuration (set up 2026-12-17)

| Item | State | Verified |
| ---- | ----- | -------- |
| Team | Dedicated Pro team, slug `gom-nha-tran`; billed to the business's card | Reported by operator |
| Project | `gom-nha-tran`, Git repository `jpham1109/GomNhaTran` | Reported by operator |
| Stable URL | `https://gom-nha-tran.vercel.app` (no custom domain, no DNS changes) | Reported by operator |
| Protection | Vercel Authentication, **All Deployments** (project level); no bypass tokens, shareable links or exceptions | Unauthenticated `curl` 2026-12-22: every path (`/`, `/contact`, `/studio/**`, `/robots.txt`, `/_next/image`, `/api/*`) → 302 to Vercel SSO |
| Paid extras | Password Protection, usage-based code/security reviews, paid integrations: all off; no extra seats | Reported by operator |
| Environment variables | `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET` (Production and Preview; not secret). No Sanity token, no Resend key, `SITE_INDEXING` unset | Reported by operator |
| Sanity CORS | `https://gom-nha-tran.vercel.app` (credentials) and `http://localhost:3100` | Reported by operator; hosted Studio login works |
| Hosted Studio | `https://gom-nha-tran.vercel.app/studio`; six singletons matched local | Reported by operator |

**First deployment.** Started manually from `feat/studio-foundation-staging` at `2eaf04b`
(build 58 s). Vercel classified it as **Production** although Preview was selected, so the
stable URL currently serves the feature-branch build, not `main`. It predates the Step 3
code (indexing policy, Node pin) and does not count towards the cutover gates. Check that
the project's Production Branch is `main` (Settings → Git) so the next Production
deployment comes from `main` after the approved merge.

**Studio registration** with Sanity (listing the hosted Studio in sanity.io/manage) is
deferred: authentication and content access work without it.

### Rules

- **No secrets in Vercel for now.** The site reads published content from the public
  dataset without a token. `SANITY_API_READ_TOKEN` in `.env.local` is unused by the code
  and is not added to Vercel. Server-only secrets (e.g. Resend in PR 8, a preview token in
  PR 6) are added as Sensitive variables, never with a `NEXT_PUBLIC_` prefix.
- **CORS: exact origins only**, never wildcards such as `https://*.vercel.app` (with
  credentials, any site on that domain could make logged-in requests). A branch Preview
  URL is not in CORS, so its Studio can't log in; verify the Studio on the stable URL, or
  add the exact Preview origin temporarily (approval) and remove it afterwards.
- **No protection bypasses** (automation bypass tokens, shareable links, exceptions).
- **Protection is not privacy for Sanity content.** Vercel Authentication protects the
  site and Studio *pages*; the Sanity dataset is public, so every published document is
  readable through the Sanity API by anyone, protected deployment or not ("Dataset
  privacy" below). Sanity permissions control who can edit.

### Node.js

Node.js **22.x** everywhere: `package.json` `engines.node` (which Vercel uses, overriding
the project setting) and `.nvmrc` (`nvm use` locally). `npm run build` first runs
`scripts/check-node-version.mjs`, which prints the Node.js version and fails the build on
any other major version, so a successful Vercel build proves it ran on 22.x (look for
`Node.js v22…` at the start of the build log). Set the project's Node.js Version setting to
22.x as well, so the two never disagree.

### Search indexing (`SITE_INDEXING`)

Fail-closed (`lib/site/indexing.ts`): the site is indexable only when `SITE_INDEXING` is
exactly `true`. Unset, empty, `false`, `TRUE`, `1`, `yes` or a typo all mean noindex:
`<meta name="robots" content="noindex, nofollow">` on every page and `robots.txt` with
`Disallow: /`. `/studio` and all its routes are **always** noindex, also after launch,
and so are `/api` responses (header).
Pages must not set their own `robots` metadata (a test enforces this).

The value is read at build time, so changing it needs a new deployment. Do not set it on
any environment until the public launch, and then only on Production.

The same policy is sent as an `X-Robots-Tag: noindex, nofollow` response header
(`robotsHeaders()`, applied in `next.config.ts` `headers()`), which also covers responses
without a meta tag (images, `robots.txt`, API routes, error pages):

| `SITE_INDEXING` | Every other response | `/studio`, `/api` and everything below them |
| --------------- | -------------------- | ------------------------------------------- |
| unset / anything but `true` | `noindex, nofollow` | `noindex, nofollow` |
| `true` | no header (meta tag says `index, follow`) | `noindex, nofollow` (permanent) |

Header rules are compiled into the build (`.next/routes-manifest.json`), so they too
change only with a new deployment. Editing `next.config.ts` restarts a running dev
server.

### Spend management

Target: $5 of additional metered usage (or the lowest amount Vercel allows), alerts on,
and production deployments paused automatically at the limit. No extra seats or add-ons.
Note that spend can exceed the limit slightly before pausing takes effect.

### Owner access

The business owner joins the Vercel team as a free **Viewer** with her own Vercel
account. During acceptance, confirm that the Viewer seat passes Vercel Authentication and
can see the staging site and Studio page. Sanity editing access (Administrator on the Free
plan, an accepted limitation) and owner onboarding wait until cutover steps 5–7 are
verified. No paid seats.

### Contact form on staging

Delivery is deferred to PR 8 (Resend, verified sending domain, server-side recipient
variable). Staging has no Resend variables, so the form **cannot send email**. Today a
submission fails with an unhandled error rather than the friendly message (the Resend
client is created at module load and throws without `RESEND_API_KEY`); that is fixed in PR
8. Any staging submission uses `test@example.com` and a message marked as a test, and only
with approval. Never send a real inquiry.

### Install warnings

A clean `npm ci` (2026-12-22) warns only about deprecated `glob@10.5.0` and
`whatwg-encoding@3.1.1`, both pulled in by `sanity` (via `archiver`/`rimraf` and `jsdom`);
they are not direct dependencies and are left to Sanity upgrades. Packages with install
scripts: `esbuild` and `sharp` (platform binaries, needed) and `fsevents` (macOS only,
optional, skipped on Vercel). Don't approve install scripts beyond these.

### Acceptance checklist (each gate in cutover step 5)

Run on the branch Preview deployment, then again on the stable deployment from `main`:

- [ ] Build log starts with `Node.js v22…`; build succeeds.
- [ ] Logged out (fresh browser profile and `curl`): every path redirects to Vercel SSO,
      including the deployment URL and branch URL as well as the stable URL.
- [ ] Logged in: `/` and `/contact` render from the canonical documents; navigation shows
      the contact link; `/about` returns 404 (draft only); no legacy document is shown.
- [ ] Indexing: pages and `/studio` carry `noindex, nofollow` (meta tag and
      `X-Robots-Tag` header, e.g. `curl -sI` with a logged-in session cookie, or the
      browser's network panel); `/robots.txt` is `Disallow: /`.
- [ ] Privacy: `/contact` shows only the business contact details; an anonymous Sanity API
      and CDN query returns no personal contact details (compare by hash, never print).
- [ ] Client bundles contain no environment values other than the two public Sanity ones,
      and no `@sanity/vision`.
- [ ] Studio (stable URL): login works; Vietnamese titles and structure; no Comments
      button; Create menu offers only Collection and Product; singletons have no
      Duplicate/Delete.
- [ ] Owner's Viewer account can pass Vercel Authentication (stable deployment).
- [ ] Spend management: limit, alerts and pause confirmed in the dashboard.
- [ ] Team-level and project-level protection both show All Deployments, with no bypasses.

---

## Dataset privacy

The dataset is public: anything **published** is readable by anyone through the Sanity
API and CDN, independent of Vercel protection. Drafts and document history are not
(anonymous requests: drafts not returned; history API → 401).

**Finding (2026-12-22, values not recorded here).** The contact page's `email` and `phone`
held personal contact details, not business ones, in two **published** documents, both
anonymously readable:

| Document | State | Revision at finding | Public since |
| -------- | ----- | ------------------- | ------------ |
| `contactPage` (canonical) | published | `IiXVqei5DwAI6fIyN6bO4Q` | 2026-12-17 (migration copy) |
| `e50979a7-9610-49d3-9de8-baba4500db29` (legacy) | published | `rddFxC9weyoCmioSep8fH7` | at least 2026-03-13 |

Both held identical values. No other document contained email- or phone-like values;
image assets carry no EXIF or location metadata. Neither document had a draft or release
version, and nothing referenced either of them.

**Remediation (2026-12-22, approved by the owner as an explicit exception to the
editorial freeze).** The approved public business contact details (`info@gomnhatran.com`,
`+84904661988`) replaced the personal values:

1. Pre-check: both documents at the revisions above with the reviewed values (compared by
   hash), no drafts, versions or references.
2. Backup `production-2026-12-22-pre-privacy.tar.gz`, verified (see "Backups").
3. Dry run, then one transaction (`pAnNBUwg6fxVQ7jmzBtXWh`, 04:36 UTC on 2026-12-23) that
   `set` only `email` and `phone` on both published documents, each guarded by
   `ifRevisionId` on its reviewed revision. No publish, unpublish, delete or draft; no
   other field touched.
4. Verified:
   - Authenticated: both documents at revision `pAnNBUwg6fxVQ7jmzBtXWh` with the
     business values, every other field unchanged, identical content to each other, no
     drafts; no document in the dataset contains the old values.
   - Anonymous API (`api.sanity.io`) and CDN (`apicdn.sanity.io`), both for a whole-dataset
     query and for the application's query shape: old values absent, business values
     present.
   - Hosted staging (signed in): `/contact`, `/`, `/collections` and `/about`, HTML and
     RSC payloads: old values absent once the stale page had regenerated (the first
     request after the change still received the old page, as described in "Cache
     propagation"). Local dev server: same result after revalidation.
   - Migration dry run: 0 creates, no blocking issues, no legacy references.

**What remains outside our control.** The legacy document was public for months, so the
old values may already be cached or copied elsewhere. They still exist in Sanity's
document history (project members only) and in the local backups taken before
2026-12-22, all of which are gitignored and never shared.

**Rules from now on.** The contact page shows business contact details only; never publish
personal contact details. The contact form's recipient will come from a server-side
environment variable in PR 8, not from the published `email` field.
