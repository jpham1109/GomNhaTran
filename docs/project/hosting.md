# Hosting and dataset operations runbook

> Sanity project `lbkb7v6e`, dataset `production` (**public**: published documents can be
> read by anyone through the API, drafts cannot). A second dataset, `development` (public,
> empty), exists; it was used only for the PR 4 write-based Studio verification on
> 2026-12-24 with synthetic content, which was deleted afterwards. The Free plan allows two
> datasets. Commands run from the
> repository root; `sanity.cli.ts` reads the project and dataset from `.env.local`.

Status (2026-12-23): **PR 2 cutover complete.** Singleton migration (2026-12-17), privacy
remediation (2026-12-22), merge and stable-deployment verification, legacy deletion and
lifecycle verification (2026-12-23) are all done and accepted; a sanitized post-cutover
backup is verified; the **editorial freeze ended on 2026-12-23**. Staging stays protected
and noindex. Owner onboarding is a separate acceptance milestone ("Owner access" below).

---

## Ground rules

- Always confirm the target first, and say which case applies:
  - **Production operations** (backups, migrations, remediation, deletions) need the
    owner's explicit approval for that specific operation. `npx sanity debug` →
    "Project config" must show `lbkb7v6e` / `production`, and the command must not
    override the dataset.
  - **Isolated tests in `development`** (approved write-based verification only) target it
    explicitly on every command (`--dataset development`, or a temporary Studio workspace
    with `dataset: 'development'`), never through `.env.local`, which stays on
    `production` and is not edited. Before the first write, confirm the project is
    `lbkb7v6e` and the dataset is `development`, not `production`. Synthetic content only
    (never copies of production documents or business details); delete it afterwards,
    restore any temporary configuration, and confirm production's document IDs and
    revisions are unchanged against a baseline taken before the test.
  - Anything else (another dataset, a new dataset, a plan change): stop and ask.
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

| Backup | Taken | Content | Status |
| ------ | ----- | ------- | ------ |
| `production-2026-12-16.tar.gz` | 2026-12-16, before PR 2 | 4 documents (3 drafts, 1 published), 2 image assets; SHA-256 `ce70320a…` | **Disposed 2026-12-23** (contained personal contact details) |
| `production-2026-12-17-pre-apply.tar.gz` | 2026-12-17, immediately before the singleton migration | Same 4 documents and revisions, 2 image assets; SHA-256 `6cfb9074…` | **Disposed 2026-12-23** (contained personal contact details) |
| `production-2026-12-22-pre-privacy.tar.gz` | 2026-12-22, immediately before the privacy remediation | 8 documents (the 4 legacy documents and the 4 canonical copies), 2 image assets; SHA-256 `86364394…` | **Disposed 2026-12-23** (contained personal contact details) |
| `production-2026-12-23-pre-legacy-deletion.tar.gz` | 2026-12-23, immediately before the legacy deletion | 8 documents at the post-remediation revisions (the 4 legacy documents and the 4 canonical copies), 2 image assets; SHA-256 `c49484aa…`. Verified free of the old personal contact details. Restores the legacy documents if ever needed (`dataset import … --missing`) | Kept |
| `production-2026-12-23-post-cutover.tar.gz` | 2026-12-23, after lifecycle verification | 4 documents (`drafts.navigation`, `drafts.homePage`, `drafts.aboutPage`, published `contactPage` @`ccbUt63Tl0N4E3tK8q5XO8`), revisions equal to the live dataset; 2 image assets whose SHA-1 and size match the live assets; all 3 image placeholders resolve; no personal contact details anywhere in the archive; SHA-256 `a92ef1bf…`. **Current restore point** | Kept |

**Disposal (2026-12-23, approved).** The three backups marked disposed, and their
`.sha256` files, were deleted from `backups/` after the post-cutover backup was verified.
They were never committed or shared and were not in the Trash. A hash-based scan of the
repository and the session's scratch folders found no other copy of the old values. Copies
may still exist in machine-level backups (e.g. Time Machine) taken while they were on disk,
and in Sanity's document history (project members only).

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
     fields (`_rev`, `_createdAt`, `_updatedAt`, and `_system`), e.g. with the
     `contentHash` helper in `scripts/sanity/singletonMigration.ts`. **Until the
     `_system` refinement lands** (`roadmap.md` → "Tooling refinements"), that helper
     counts `_system` as content: documents last published from the Studio carry
     `_system.base`, so a restored document can hash differently with identical content.
     Remove `_system` from both sides before hashing, or compare field by field; treat a
     difference only in `_system` as a match and any other difference as a mismatch.
   - **Normalize image references first.** Exports replace each image reference with an
     `_sanityAsset` placeholder (`image@file://./images/<sha1>-<w>x<h>.<ext>`), while the
     live dataset holds `asset._ref` (`image-<sha1>-<w>x<h>-<ext>`). Compare both sides in
     the same form, e.g. by comparing two exports, or by mapping placeholders and
     references to their SHA-1. The SHA-1 also verifies the archived image file itself
     (it equals the file's SHA-1 and the live asset's `sha1hash`).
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

Status:
- Steps 1–4 done (2026-12-17, transaction `IiXVqei5DwAI6fIyN6bO4Q`).
- Step 5 done: Gate 1 on the branch Preview of `884c23b` (2026-12-23); Gate 2 merge approval
  for `97074c5` (PR #14, merge commit `bc9df8e`); Gate 3 on the stable Production
  deployment from `main` (2026-12-23). The temporary Preview CORS origin was removed after
  Gate 3. Owner authentication is a separate onboarding acceptance item, not a cutover gate.
- Step 6 done: privacy remediation (2026-12-22, transaction `pAnNBUwg6fxVQ7jmzBtXWh`, an
  approved exception to the freeze) and legacy deletion (2026-12-23, below).
- Step 7 done on `contactPage` and accepted (2026-12-23, "Lifecycle verification record"
  below).
- Post-cutover backup verified and the editorial freeze **ended on 2026-12-23**. The
  cutover is complete.

**Revisions after the migration record.** The migration verification above (2026-12-17)
remains the record of the migration: the `contactPage` copy was created at revision
`IiXVqei5DwAI6fIyN6bO4Q` from legacy `e50979a7-9610-49d3-9de8-baba4500db29` at revision
`rddFxC9weyoCmioSep8fH7`. Both documents were then changed intentionally by the approved
privacy remediation (2026-12-22), after which both were at revision
`pAnNBUwg6fxVQ7jmzBtXWh` with identical content (the dry run then reported the contact page
as "already copied"). The post-remediation dry run fingerprint `5858ef0c9ee2d966` described
only that state and authorised nothing. That state no longer exists: the legacy document
was deleted (2026-12-23, "Legacy deletion record") and `contactPage` was republished during
step 7; the current state is recorded in "Lifecycle verification record" and the
post-cutover backup ("Backups").

The editorial freeze lasts from the final dry run (step 4) through cutover verification
(step 5), privacy remediation, legacy reconciliation and deletion (step 6), and lifecycle
verification (step 7); it ends only when step 7 has been accepted and a sanitized
post-cutover backup has been verified. During steps 5–7 the only permitted writes are
individually approved ones (privacy remediation, reference reassignments, legacy deletion,
and the step 7 lifecycle test, an approved exception limited to the documents it names).
Owner onboarding starts only after steps 5–7 are verified. (Completed: the freeze ended on
2026-12-23.)

The migration never creates `siteSettings` or `collectionsPage` (no source documents):
open them in the Studio and the first edit creates the canonical draft.

There is no legacy fallback in the queries by design: a fallback to "the first document
of the type" would resurrect a legacy published document after the canonical one is
unpublished.

### Editorial freeze

Nobody edits, publishes or unpublishes in the Studio, and no other script or import runs
against the dataset, from the final dry run until step 7 is accepted and the sanitized
post-cutover backup is verified (steps 4–7). During steps 5–7 the only permitted writes
are individually approved ones: privacy remediation, reference reassignments, the legacy
deletion, and the step 7 lifecycle test as an approved exception (limited to the documents
it names, restored afterwards). The project currently has one member, so the freeze means the operator alone works in the
dataset; with more editors, tell them before starting and after finishing. `--apply`
refuses to run without `--freeze-confirmed`.

**Completed.** The PR 2 freeze ran from the final dry run on 2026-12-17 until
2026-12-23, when step 7 was accepted and the sanitized post-cutover backup was verified.
Approved writes during it: the migration copy, the privacy remediation, the legacy
deletion and the step 7 lifecycle test. Normal editing may resume. The former standing rule (do not use "Discard changes" on
the draft-only singletons, because it deleted their only copy) was **retired on
2026-12-24**, when the PR 4 safeguard passed acceptance ("Owner access"). It applies again
if the safeguard is ever removed, or until the checks are repeated after a Sanity upgrade.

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
   (Historical: the migration verified, the pre-migration backups were disposed on
   2026-12-23; the current restore point is `production-2026-12-23-post-cutover.tar.gz`.)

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

### Legacy deletion record (2026-12-23)

Approved separately after Gate 3. Deleted, in one transaction (`VUqXkPjCsa93wyRbynYRiC`,
21:49 UTC), exactly:

| Legacy ID | Type | State | Revision at deletion | Canonical copy (unchanged) |
| --------- | ---- | ----- | -------------------- | -------------------------- |
| `drafts.df266a44-2dd9-4b8e-9c78-eaa178067dba` | navigation | draft | `fd4ab727-a22a-44c3-a731-e1580788677e` | `drafts.navigation` @`IiXVqei5DwAI6fIyN6bO4Q` |
| `drafts.7ca57e4d-2e3a-49b1-96b2-ea19453f0671` | homePage | draft | `1b9de1e1-b1c1-48e4-a4ce-d8c0c16a443a` | `drafts.homePage` @`IiXVqei5DwAI6fIyN6bO4Q` |
| `drafts.a4188eef-7660-497a-a769-11bc0b61c035` | aboutPage | draft | `98f6c22c-a1a9-4a2f-bf27-d1a9ebbce6ba` | `drafts.aboutPage` @`IiXVqei5DwAI6fIyN6bO4Q` |
| `e50979a7-9610-49d3-9de8-baba4500db29` | contactPage | published | `pAnNBUwg6fxVQ7jmzBtXWh` | `contactPage` @`pAnNBUwg6fxVQ7jmzBtXWh` |

Procedure: fresh backup (`production-2026-12-23-pre-legacy-deletion.tar.gz`, verified and
free of personal contact details); pre-check of legacy and canonical revisions, content
hashes (each legacy document identical to its canonical copy), references (none to legacy
IDs, strong or weak; all others resolve) and the dry-run fingerprint `5858ef0c9ee2d966`;
a server-side dry run with one deliberately wrong revision, rejected with HTTP 409 and
nothing written; a correct server-side dry run; then the transaction. Each delete was
preceded by a content-neutral patch guarded by `ifRevisionId`, so any change since review
would have aborted the whole transaction.

Verified afterwards: no document with a legacy base ID remains in any state; the four
canonical copies kept their revisions and content hashes; 18 documents and 2 image assets
remain, with no unresolved reference; the dry run shows every singleton at its canonical
ID with nothing to copy and nothing blocking (fingerprint `425214dc4a4cc944`, describing
this state only); the anonymous API and CDN return only `contactPage` with the business
details; on the stable deployment `/`, `/contact` and `/collections` return 200, `/about`
remains 404 (draft only), and the Studio opens all four singletons on their canonical
documents.

### Lifecycle verification record (2026-12-23)

Approved separately, limited to the canonical `contactPage`, on the stable deployment's
Studio (`https://gom-nha-tran.vercel.app/studio`). The only content change was the
Subheadline, from "Drop a line" to "Drop a line (lifecycle test)" and back; contact details
stayed the approved business ones throughout. Before the test: published at revision
`pAnNBUwg6fxVQ7jmzBtXWh`, no draft; a snapshot of every document's revision and content
hash and of `contactPage` itself was kept in `backups/` (gitignored).

| Step (UTC) | Dataset | Anonymous API / CDN | Stable site |
| ---------- | ------- | ------------------- | ----------- |
| Draft edit | `drafts.contactPage` created; published unchanged | published unchanged; drafts not returned | unchanged (draft isolated) |
| Publish 22:30:35 | published with test text, draft removed | API at once; CDN 22:32:36 | `/contact` shows test text by 22:32:39 |
| Unpublish ~22:33:00 | published removed, content kept as draft | API at once (no contact page); CDN 22:33:36 | `/contact` 404 by ~22:33:50; home navigation drops the contact link by 22:34:55; no legacy fallback |
| Republish 22:35:10 | published again, draft removed | CDN 22:35:17 | `/contact` 200 and navigation link back by 22:37:08 |
| Restore + publish 22:38:00 | original Subheadline, no draft | API and CDN original | original by 22:38:25 |

Final state: `contactPage` published at revision `ccbUt63Tl0N4E3tK8q5XO8`, no draft; every
content field identical to the pre-test snapshot, `_id`, `_type` and `_createdAt`
preserved. The other 17 documents kept their revisions and content. No legacy document,
no duplicate `contactPage`, only the three expected singleton drafts (`homePage`,
`navigation`, `aboutPage`), and no unresolved reference. The anonymous API and CDN and
every page carry no personal contact details; `/about` remains 404; dry run: nothing to
copy, nothing blocking (fingerprint `59a95744a47e4022`, describing this state only).

Findings:
- **Propagation takes about 2 minutes** from publish or unpublish to the stable site (Sanity
  CDN cache of up to ~60–120 s, then the page's 60 s revalidation; each route updates
  independently, so `/contact` and the home page navigation can disagree briefly). Tell
  editors to allow a few minutes; on-demand revalidation can shorten this later.
- **Studio publishes add `_system.base`** (the revision the draft was based on) to the
  published document. It is system metadata, but `contentHash` in
  `scripts/sanity/singletonMigration.ts` treats it as content, so the restored page hashes
  differently from the pre-test one although every content field is identical. Compare
  content without `_system` in future checks (tooling follow-up).
- **Unpublished singletons show as "Untitled"** in the Studio's Published view (the fixed
  title only applies when a version exists in that view); worth covering in onboarding.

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
| Protection | Vercel Authentication, **All Deployments** at project and team level (team default for new projects too; changing protection needs the Owner role); Password Protection off; no bypass secrets, shareable links, exceptions or OPTIONS bypass; protected sourcemaps on | Dashboard 2026-12-23 (project and team settings, External Access empty); unauthenticated `curl` 2026-12-23 on every address of the Preview and the stable Production deployment → 302 to Vercel SSO |
| Paid extras | Password Protection, usage-based code/security reviews, paid integrations: all off; no extra seats | Reported by operator |
| Environment variables | `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET` (Production and Preview; not secret). No Sanity token, no Resend key, `SITE_INDEXING` unset | Dashboard 2026-12-23; client bundles contain no other values |
| Production branch | `main`; Node.js Version setting 22.x | Dashboard 2026-12-23 |
| Sanity CORS | `https://gom-nha-tran.vercel.app` (credentials) and `http://localhost:3100`. The temporary exact Preview origin for Gate 1 was removed after Gate 3 (2026-12-23) | sanity.io/manage 2026-12-23; the project has no API tokens |
| Hosted Studio | `https://gom-nha-tran.vercel.app/studio` | Gate 3 and step 7, 2026-12-23 |
| Spend | $10 budget on all metered resources, alerts at 50/75/100 %, projects paused at 100 % | Dashboard 2026-12-23; accepted by the operator |

**First deployment.** Started manually from `feat/studio-foundation-staging` at `2eaf04b`
(build 58 s). Vercel classified it as **Production** although Preview was selected; it
predated the Step 3 code and did not count towards the cutover gates. Resolved: since the
PR 2 merge the stable URL serves the Production deployment built from `main` (merge commit
`bc9df8e`, verified in Gate 3).

**Studio registration** with Sanity (listing the hosted Studio in sanity.io/manage) is
deferred: authentication and content access work without it.

### Rules

- **No secrets in Vercel until approved.** Public pages read published content from the
  public dataset without a token. Since PR 6, `SANITY_API_READ_TOKEN` is used only by
  draft preview, server-side, and only when `GNT_DRAFT_PREVIEW_ENABLED` is `true`
  ("Draft preview (PR 6)"); neither is set in Vercel yet. The project's only API token
  is the local test token `gnt-draft-preview-local` (see "Tokens in use"). Server-only secrets (the preview token,
  Resend in PR 8) are added as Sensitive variables, never with a `NEXT_PUBLIC_` prefix.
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
`Node.js v22…` at the start of the build log). The project's Node.js Version setting is
22.x as well (set 2026-12-23), so the two never disagree; Gate 1 and Gate 3 builds logged
`Node.js v22.24.0 (required 22.x)`.

### Search indexing (`SITE_INDEXING`)

Fail-closed (`lib/site/indexing.ts`): the site is indexable only when `SITE_INDEXING` is
exactly `true`. Unset, empty, `false`, `TRUE`, `1`, `yes` or a typo all mean noindex:
`<meta name="robots" content="noindex, nofollow">` on every page and `robots.txt` with
`Disallow: /`. `/studio` and all its routes are **always** noindex, also after launch,
and so are `/api` responses (header).
Pages must not set their own `robots` metadata (a test enforces this). The one exception:
every page rendered in draft preview is `noindex, nofollow` whatever `SITE_INDEXING`
says (`app/(site)/layout.tsx`; preview responses are also `private, no-store`).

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

In place (verified 2026-12-23): one $10 budget on all metered resources (the operator
accepted $10 rather than the original $5 target), alerts at 50 %, 75 % and 100 %, and
projects paused automatically at 100 %. No extra seats or add-ons; adding repository
committers as paid members is off. Spend can exceed the limit slightly before pausing
takes effect.

### Owner access

Owner onboarding is a **separate acceptance milestone**, not part of the cutover. It has
two parts (`roadmap.md` → "Owner account onboarding" and "Owner editorial onboarding"):

- **Account onboarding — done.** The owner has joined the Vercel team and the Sanity
  project and, with her own account, opened the protected staging site (passing Vercel
  Authentication) and the hosted Studio (reported by the maintainer 2026-12-25). No paid
  seats. Her roles are Vercel team role **Billing** and Sanity project role
  **Administrator** (Administrator is an accepted Free-plan limitation), confirmed by the
  maintainer 2026-12-25.
- **Editorial onboarding — after PR 6** (secure draft preview), combining the former
  stages 1 (edit Homepage and Store drafts) and 2 (preview drafts on staging). The owner
  may prepare drafts before then (decided 2026-12-25); anything she would publish stays
  subject to review first. Every item below remains an acceptance requirement.

Editorial onboarding acceptance (drafts may be prepared meanwhile; nothing is published
without review):
- [x] The "Discard changes" safeguard for draft-only singletons is in place (required).
      Implemented in PR 4 (`sanity/singletonGuards.ts`, `sanity/studioOptions.ts`).
      **Accepted 2026-12-24** against Sanity 5.12.0 (repeat after every Sanity upgrade):
      read-only checks 1–3 below on the production dataset, and the write-based lifecycle
      in the `development` dataset with synthetic content (since deleted): draft-only
      Homepage → Discard disabled with the Vietnamese explanation; published with a later
      draft edit → Discard enabled, and discarding left the published version intact (same
      revision); after Unpublish → Discard disabled again; neither header chip (Draft or
      Published) opened a menu at any stage. Checks:
      1. Homepage, Navigation and Our Story (draft-only): the footer's "Discard changes"
         is disabled, with the Vietnamese explanation as its tooltip.
      2. Right-clicking the "Draft" chip in the document header opens no menu, and the
         Releases tool is absent from the top bar.
      3. Contact (published, no draft): Discard is unavailable as before ("no changes").
      4. A Store draft keeps Sanity's ordinary Discard (verified in `development`: enabled,
         and discarding an unpublished Store draft deleted it after Sanity's usual
         confirmation).
- [x] She can open the protected staging site and the hosted Studio with her own account
      (account onboarding, reported 2026-12-25).
- [x] Her roles are confirmed and recorded above: Vercel **Billing**, Sanity
      **Administrator** (confirmed by the maintainer 2026-12-25).
- [ ] Onboarding material covers Unpublish (in the Published view), "Untitled" for
      unpublished singletons and the ~2 minute propagation delay. (Sanity login on the
      hosted Studio works: account onboarding.)
- [ ] The Navigation draft's menu item without a label is fixed (`mainNav[].label`
      required; `roadmap.md` → "Studio refinements").
- [ ] A fresh, verified backup is taken before the owner's first edits ("Backups").
- [ ] Decisions on the remaining Studio actions: Tasks, "Paste document" on singletons and
      "Untitled" for unpublished singletons (`roadmap.md` → "Studio refinements").
- [ ] Secure draft preview on staging works for her (PR 6; "Draft preview (PR 6)" →
      owner acceptance).
- [ ] Protected preview acceptance includes **hydration-error monitoring**: with the
      browser console open, cold loads (fresh profile or cleared cache) and warm reloads
      of the Homepage and Contact page at mobile and desktop widths show no React
      hydration errors (production: "Minified React error #418/#423/#425"; development:
      "Hydration failed"). Any occurrence blocks acceptance until explained. Recorded as a
      future automated browser smoke test (`roadmap.md` → "Continuous Integration").
- [ ] Before official Store content is published, the Contact page's existing location
      and contact details are reconciled against the shared Store records, so the
      Homepage (which lists eligible Store documents from PR 5) and the Contact page
      (legacy locations until the locations cutover) do not disagree. Visitor access to
      the studio is the owner's decision: no Store record may present it as open to
      visitors unless she confirms it.
- [x] The Homepage form has been reviewed in the Studio (2026-12-24; read-only on
      production, write-based in `development`): a draft without a hero image saves but
      the image is a blocking error; an uploaded image without alt text is a blocking
      error; a valid hero with an incomplete optional section shows only a warning and
      publishes; hidden legacy values (a partial story CTA, weak references to deleted
      documents) cause no errors and survive Publish and Unpublish unchanged. Checked: Vietnamese groups and labels in
      page order, hidden merchandise fields and story CTA absent, optional sections
      showing warnings (not errors) while incomplete, Publish enabled for the current
      draft (not clicked), and image hotspot available. Since the Homepage source
      cutover (`HOMEPAGE_SOURCE = 'homePage'`, PR 5), publishing a Homepage with a
      complete hero changes the live site (after the usual ~2 minute propagation
      delay); onboarding material must say so, and that publishing stays subject to
      review. No Homepage is published yet, so the site shows the fallback page.
- [x] The Store form has been verified interactively (**PR 3 verification**, done
      2026-12-24 in `development` with synthetic content, since deleted). Results: initial
      values hidden, unconfirmed, private, hours unconfirmed, order 10 (first store); slug
      "Bát Tràng Đông ví dụ TEST" → `bat-trang-dong-vi-du-test`; blocking errors for owner
      confirmation, an address or directions link on a private location, confirmed hours
      with undetermined days (missing days listed), a closing time before the opening
      time, `24:00` as an opening time, and a notice ending before it starts; Sanity's
      built-in "Slug is already in use" for a duplicate slug; no Delete or Duplicate;
      ordinary Discard. **"Đủ điều kiện hiển thị trên website" does list unpublished
      drafts** that meet the rules (the site never shows them). Two built-in messages are
      English (duplicate slug; `24:00` not an allowed opening time). Checked:
      safe initial values (hidden, unconfirmed, private, unconfirmed hours, order after
      existing stores); Vietnamese slug generation (e.g. "Bát Tràng" → `bat-trang`) and
      the duplicate slug error (Sanity's built-in uniqueness check, which applies
      alongside our slug rules); blocking validation (owner confirmation, no address or
      directions for private locations, opening hours and notices); Delete and Duplicate
      absent; and whether "Đủ điều kiện hiển thị trên website" also lists unpublished
      drafts that meet the rules. Onboarding material explains that this list is
      eligibility, not what the site shows, and that anything published is publicly
      readable even when the site does not display it.

### Draft preview (PR 6)

Lets signed-in editors see **unpublished Homepage and Store content** on the site before
publishing. Design: `architecture.md` → "Draft preview (PR 6)". Everything fails closed:
without the switch, the token, a valid preview secret and a valid session, the site shows
published content (or the fallback) only.

**What it covers.** Only the Homepage (`/`) renders drafts: the Homepage document and the
Store rows on it. Every other page, the navigation, site settings, page availability and
the Contact page (both Contact source switches) stay published. `HOMEPAGE_SOURCE =
'fallback'` turns draft rendering off as well.

#### Configuration (not yet done: needs approval)

| Variable | Value | Vercel environment | Notes |
| -------- | ----- | ------------------ | ----- |
| `GNT_DRAFT_PREVIEW_ENABLED` | exactly `true` | **Production only** (the protected stable URL) | Server-only. Anything else, or unset, disables preview (fail-closed, like `SITE_INDEXING`) |
| `SANITY_API_READ_TOKEN` | a dedicated **Viewer** robot token | **Production only**, type **Sensitive** | Server-only; never `NEXT_PUBLIC_`; never in Git, chat, logs, screenshots or URLs |

- **Branch (Preview) deployments stay token-free** by default, so preview is unavailable
  there (the enable route answers 404). The Studio cannot log in on branch URLs anyway
  (CORS is exact-origin).
- Vercel applies variable changes to **new deployments** only: redeploy after changing
  either variable.
- **No CORS change is needed.** The Studio is served from the same origin as the site
  (`/studio`), which is already in CORS; the preview action talks only to that origin.
- Deployment protection, CORS and indexing settings are unchanged by PR 6.

**Token setup** (by the maintainer, when approved; Claude never creates tokens):
1. sanity.io/manage → project → API → Tokens → Add API token, name `gnt-draft-preview`,
   permission **Viewer** (read-only; reads drafts, cannot write).
2. Copy the value once into Vercel (Production, Sensitive) as `SANITY_API_READ_TOKEN`, and
   set `GNT_DRAFT_PREVIEW_ENABLED=true` (Production). Redeploy.
3. For the local positive integration tests only: put the same or a second Viewer token in
   `.env.local` (gitignored), replacing the old unused value, plus
   `GNT_DRAFT_PREVIEW_ENABLED=true`. Remove both afterwards if no longer needed.
4. Record the token's name and creation date here (never its value).

**Tokens in use** (names and metadata only; values never recorded):

| Name | Permission | Created | Expires | Purpose | Where |
|---|---|---|---|---|---|
| `gnt-draft-preview-local` | Viewer (reads drafts; read-only) | 2026-12-27 18:52 UTC (2026-12-27 13:52 EST; 2026-12-28 01:52 ICT) | 2027-01-26 | PR 6 local positive integration testing | `.env.local` only, never Vercel |

The creation time is from `sanity tokens list` (2026-12-29), which shows labels, roles and
dates, never values. The Production token `gnt-draft-preview` has not been created yet;
add its row when it is. Delete `gnt-draft-preview-local` in sanity.io/manage (and its
`.env.local` value) once local testing is no longer needed, or let it expire.

**Revocation versus rotation.**
- *Rotation* (routine, or after suspected exposure while the old token must keep working
  until the switch): create a new Viewer token, replace `SANITY_API_READ_TOKEN`, redeploy,
  then delete the old token. Preview sessions are signed with a key derived from the
  token, so rotation ends every open preview session; editors re-open preview from the
  Studio.
- *Revocation* (immediate): delete the token in sanity.io/manage. Draft reads fail at once;
  pages in an open preview show "Không tải được bản nháp" and **no content** (never
  published content dressed as a preview), and new preview entries are refused (the
  secret cannot be looked up). Then set `GNT_DRAFT_PREVIEW_ENABLED` to `false` (or remove
  the token variable) and redeploy so the indicator no longer appears, or rotate in a new
  token.

**Rollback.** In order of reach: (1) set `GNT_DRAFT_PREVIEW_ENABLED=false` and redeploy
(preview off; open sessions show "Phiên xem trước đã kết thúc" and published content);
(2) delete the token; (3) revert the PR 6 commits. Published rendering, static caching and
indexing do not depend on preview, so none of these affects ordinary visitors.

#### Owner workflow

1. In the hosted Studio (stable URL, her own login), open the Homepage (**Trang chủ**) or a
   Store and edit as usual; drafts save automatically.
2. Open the **…** menu beside **Publish** at the bottom of the document and choose
   **Xem trước trên trang web**.
   After a moment a dialog says the preview is ready (**Bản xem trước đã sẵn sàng**);
   click **Mở bản xem trước** and a new tab opens the Homepage with her drafts. Open it
   within the hour: an unused preview expires like any other.
3. A dark-red bar at the bottom of every page says **Đang xem trước bản nháp**, that only
   the Homepage and Store content are drafts, and that preview applies to **every tab of
   that browser** (the preview cookies belong to the browser, not the tab) and ends one
   hour after opening. Other pages in that browser are the published versions.
   Tabs of the site that were already open do not change by themselves: they show
   preview, its end after an hour, or its exit only on their next request (a link,
   a refresh). Refresh any open tab of the site after entering or leaving preview.
4. **Thoát xem trước** ends preview and returns to the published Homepage. After an hour
   the bar says **Phiên xem trước đã kết thúc**; open preview again from the Studio.
5. Publishing still follows review. Preview shows what publishing would show, using the
   same rules: a Store appears only if it is marked visible on the website and confirmed
   by the owner, private locations never show an address, and hours appear only when
   confirmed.

#### Privacy notes

- **Preview secrets are short-lived bearer credentials.** Each click creates one: a draft
  system document (`sanity.previewUrlSecret`, readable only with a token) written by the
  editor's own Studio session. Anyone holding a secret could enter preview until it
  expires one hour after creation; it is not single-use. It is sent in a form body, never
  in a URL, and the site never logs it. Expired secrets are deleted by the library the
  next time a preview is opened, so a few may appear in dataset exports; they are not
  business content. Shared ("share preview") secrets are never accepted.
- **Assets are not confidential because a draft uses them.** Uploading an image or file in
  the Studio creates a public asset with a permanent CDN URL, readable by anyone who has
  the URL, whether or not the draft is ever published. Do not upload anything that must
  stay private.
- Draft *documents* are not readable without a token; that is what keeps unpublished
  text private, with or without Vercel protection.

#### Verification record (2026-12-26, before merge): mocked and stubbed

Everything in this section ran **without** a real token or real draft content: a fake
token against the real API (failure paths), a local stub of the query API (positive
path), unit tests and a local Chrome test page. The real integration test follows in the
next section.

Local production builds of the branch in disposable copies, no real token:
- `/` and the other CMS pages remain static (`○`, revalidate 1m); ordinary responses are
  `s-maxage=60, stale-while-revalidate`, cache HIT, no preview markup, unchanged before,
  during and after a preview session.
- Preview off: enable → 404 (POST) / 405 (GET); the real Draft Mode cookie alone → published
  content, "ended" notice, noindex, `private, no-store`; a forged Draft Mode cookie →
  ordinary cached page.
- Preview on with an invalid token (real API): no Origin, cross-origin, `Sec-Fetch-Site:
  cross-site` → 403; secret only in the URL, JSON body, malformed or unknown secret → 401;
  no cookie set on any failure. A valid session whose draft read fails (401 from Sanity)
  → notice only, no content; the token appears in no log.
- Positive path against a local stub of the query API (real GROQ via groq-js over a modelled
  drafts perspective): draft-only Homepage, a draft override of a published Store, a draft
  that hides a visible Store, a draft-only unconfirmed Store (excluded), a duplicate slug
  (one row, shared order), a private draft Store (no address). Expired, foreign-origin
  and shared-access secrets → 401. Valid entry → 303 to `/` with `__prerender_bypass`
  and `gnt-preview-session` (HttpOnly, Secure, SameSite=Lax, Max-Age 3600). With
  `SITE_INDEXING=true`: ordinary pages `index, follow`, preview pages `noindex, nofollow`.
  Exit → both cookies cleared, published page. Browser: banner at 390 px and desktop,
  cookies invisible to page scripts, exit button works, no console or hydration errors.
- Hardening (unit tests on the enable/exit logic, `lib/preview/handlers.ts`): another
  media type → 415; a body over 1 KB → 413, counted on the bytes actually read (also
  without `Content-Length`, reading stops past the limit); an unreadable or non-UTF-8 body
  or an invalid `Content-Length` → 400; a failure to initialize the draft client, use
  Draft Mode or set the session cookie → generic 500. None sets an authorization cookie
  (a session cookie that cannot be set after Draft Mode was enabled disables it again);
  nothing is logged.
- Studio entry (2026-12-27): Chrome, on a local test page, confirmed that a form with
  `rel="noopener"` submitted into a named window pre-opened by `window.open` reuses it
  and keeps `window.opener`; submitted into `_blank` from a click, it opens a new tab
  without opener, with `Origin` and `Sec-Fetch-Site: same-origin` sent and the secret only
  in the body. The action therefore uses two clicks with no pre-opened window: the first
  creates the secret (never throws; the button always becomes usable again), the
  dialog's click submits into a new tab, and the form is always removed (unit tests).
- Build output: no token variable name, preview switch or draft client code in browser
  chunks; Studio-only chunks are not loaded by site pages; no fixture content.
- Studio (dev, production dataset, read-only): **Xem trước trên trang web** appears in
  the Homepage's **…** menu beside Publish. Not clicked: running it writes a preview
  secret, which belongs to the approved positive integration test.

#### Real integration verification (2026-12-29, `development` dataset, before merge)

Real Sanity API, real Studio, real Chrome, at commit `fc3c824`. The maintainer's
dedicated read-only Viewer token `gnt-draft-preview-local` ("Tokens in use") was in `.env.local` (git-ignored, untracked; the
token's value and the preview secrets were never printed or logged). Every server ran
with `NEXT_PUBLIC_SANITY_DATASET=development` and `GNT_DRAFT_PREVIEW_ENABLED=true` set in
the process environment; `.env.local` itself was not changed. The Studio, its document
list and every request confirmed the `development` dataset before anything was written.
Ran on `localhost:3100`, the only local origin in CORS (no CORS change).

**Test data (temporary, removed afterwards).** The `development` dataset held only system
documents (12: access groups and retention), so no existing content was in the way. Created
with the CLI login (`sanity exec --with-user-token`, a script that refused any other
dataset and used `create`, never replace): a synthetic 1600×1000 gradient image; a
draft-only `drafts.homePage` ("GNT-IT Trang chủ bản nháp", hero with that image, stores
section); a published Store `gnt-it-store` ("GNT-IT Cửa hàng ĐÃ XUẤT BẢN", visible,
confirmed, open with confirmed hours) and its unpublished edit `drafts.gnt-it-store`
("GNT-IT Cửa hàng BẢN NHÁP", another area label). The Studio action added three
`sanity.previewUrlSecret` drafts. Nothing else was written.

| # | Check | Result |
|---|---|---|
| 1 | Viewer token against the real API | Authenticated `raw` and `drafts` reads 200; it read the draft Homepage headline that anonymous requests (200, `null`) cannot. A dry-run write with the token → 403 `mutationError`: read-only. |
| 2 | Test content | Draft-only Homepage and a published Store with a distinguishable draft edit, as above. |
| 3 | Studio two-click workflow (dev; then the production build, from a Store document) | **Xem trước trên trang web** in the **…** menu beside Publish → no window opened; the dialog **Bản xem trước đã sẵn sàng** appeared → **Mở bản xem trước** opened one new tab. Works on Homepage and Store documents. |
| 4 | New tab | URL exactly `http://localhost:3100/` (no secret, no query), `window.opener === null`, empty `document.referrer`, one history entry; preview cookies not visible to page scripts; no secret in the server log. |
| 5 | Rendering | Draft hero headline, subheadline and image; stores section with "GNT-IT Cửa hàng BẢN NHÁP", its address and hours. The published Store name never appeared in preview. |
| 6 | Independent session during preview | Cookieless requests at the same time: the published fallback ("Gốm Nhà Trần"), no `GNT-IT` text, no banner; on the production build cache HIT, `s-maxage=60`, `index, follow`, no `Set-Cookie`. |
| 7 | Headers, noindex, cookies (production build, `SITE_INDEXING=true`) | Entry 303 → `/`, `private, no-store, max-age=0`, `Referrer-Policy: no-referrer`, sets `gnt-preview-session` (HttpOnly, Secure, SameSite=Lax, Max-Age 3600, host-only) and Next.js's `__prerender_bypass` (HttpOnly, Secure, SameSite=None). Preview `/`: `private, no-cache, no-store, max-age=0, must-revalidate`, robots meta `noindex, nofollow` while ordinary pages say `index, follow`. Tampered secret 401, secret only in the URL 401, cross-origin 403, none sets a cookie. A secret already used once was accepted again (bearer, not single-use, as designed). Ordinary cached responses never contained draft content before, during or after preview. |
| 8 | Exit | **Thoát xem trước** (browser) and a scripted exit → 303 → `/`; both cookies expired (`__prerender_bypass` Expires 1970, `gnt-preview-session` Max-Age 0); the next `/` is the ordinary cached page (published fallback, `index, follow`). |
| 9 | Console and hydration | Fresh loads and warm reloads of the preview at 1440 px and 500 px windows and in a 390 px same-origin iframe (Chrome would not shrink the window below 500 px): no console errors or warnings, no hydration errors (console capture confirmed with a probe message). At 390 px the bar is 158 px tall, the exit button visible, no horizontal overflow. Same after exit. |
| 10 | Local production build | Steps 3–9 repeated on `next build` + `next start` (`/` still `○`, revalidate 1m; no token or preview-switch name in browser chunks). |

**Observations (no defects in PR 6 code):**
- `next start` derives `request.url` from the address it listens on, not from the
  `Host` header. Behind a local proxy on another port the enable route therefore
  answered 403 (fail-closed, no cookie set); served directly, entry worked. On Vercel,
  `request.url` must equal the public origin; this is verified by the owner acceptance
  below, not yet on Vercel.
- On draft-mode responses Next.js labels `x-nextjs-cache: HIT`, although it bypasses
  the response cache (no cache key; `private, no-store`; draft content proved a fresh
  render, and independent requests never received it). A label only.
- After the test image was deleted, its CDN URL still answered 200 (CDN caching),
  illustrating the privacy note above: assets are public and may stay reachable.

**Cleanup.** Deleted exactly the three test documents, the three preview secrets created
during the test (none existed before) and the test image; the `development` dataset is
back to its 12 system documents, with no drafts or secrets. The `production` dataset was
not touched (last update 2026-12-23; no preview secrets; no test content). The temporary
script, state file and local servers were removed.

**Still required:**
- [x] **Positive integration test before merge**: passed on 2026-12-29 (above).
- [ ] **Owner acceptance after merge** on the stable protected deployment (after the
      configuration above): the owner workflow end to end, at mobile and desktop widths,
      with the hydration-error check ("Owner access" acceptance). Confirm that entry
      succeeds on Vercel (the enable route sees the public origin) and that the new tab
      has no opener and no secret in its URL.

#### PR 9 security gate (before removing deployment protection)

Draft privacy must not depend on Vercel protection. Before protection is removed, verify
on the production deployment and record the results here:
- [ ] Logged-out visitors: `/` and every page show published content only; no
      `data-preview-banner`; `X-Robots-Tag`/robots meta as intended for launch.
- [ ] `POST /api/draft-mode/enable` with no secret, a forged or expired secret, a
      shared-access secret, cross-origin, by GET, with another media type or an
      oversized body is refused (401/403/405/415/413) and sets no cookie; a forged `__prerender_bypass` or `gnt-preview-session` cookie renders
      published content.
- [ ] Preview responses are `private, no-store` and noindex even with `SITE_INDEXING=true`;
      ordinary responses remain cacheable and contain no draft content after a preview
      session in another browser.
- [ ] Browser bundles contain no token, token variable name or draft client; the token is
      a Viewer token, Production-only, Sensitive; branch deployments have none.
- [ ] Anonymous Sanity API and CDN queries return no drafts (including preview secrets).
- [ ] Sanity project members with write access are reviewed: anyone who can write drafts
      can create preview secrets.
- [ ] Decision recorded: keep preview enabled after launch, or turn it off.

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

Run on the branch Preview deployment, then again on the stable deployment from `main`.
Results for PR 2: all items passed on the Preview of `884c23b` (Gate 1) and on the stable
deployment from `main` at `bc9df8e` (Gate 3), 2026-12-23, except the owner item, which
moved to the onboarding milestone ("Owner access"). Keep the list for future cutovers.

- [ ] Build log starts with `Node.js v22…`; build succeeds.
- [ ] Logged out (fresh browser profile and `curl`): every path redirects to Vercel SSO,
      including the deployment URL and branch URL as well as the stable URL.
- [ ] Logged in: `/` and `/contact` render from the canonical documents; navigation shows
      the contact link; `/about` returns 404 (draft only); no legacy document is shown.
- [ ] No React hydration errors in the browser console on cold and warm loads of `/` and
      `/contact` at mobile and desktop widths (production wording: "Minified React error
      #418/#423/#425").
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
- [ ] Owner's account can pass Vercel Authentication (stable deployment) — now an
      onboarding acceptance item.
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
2. Backup `production-2026-12-22-pre-privacy.tar.gz`, verified (see "Backups"; disposed
   2026-12-23).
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
document history (project members only). The local backups that contained them were
disposed on 2026-12-23 ("Backups"); the remaining backups are verified free of them.

**Rules from now on.** The contact page shows business contact details only; never publish
personal contact details. The contact form's recipient will come from a server-side
environment variable in PR 8, not from the published `email` field.
