# Hosting and dataset operations runbook

> Sanity project `lbkb7v6e`, dataset `production` (the only dataset; **public**: published
> documents can be read by anyone through the API, drafts cannot). Commands run from the
> repository root; `sanity.cli.ts` reads the project and dataset from `.env.local`.

Status: dataset sections complete (PR 2). Hosting sections (Vercel, access, CORS, contact
form testing, launch) are completed in PR 2 Step 3.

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
5. **Deploy** the application with canonical-ID queries, only after step 4 is verified.
6. **Legacy deletion:** reconcile references (below), then request separate approval
   listing each legacy ID; back up, then delete.
7. **Lifecycle verification:** publish, unpublish and republish Stores & Contact on
   staging; navigation and `/contact` follow the canonical document (allow for cache
   propagation, below), and no legacy document is ever shown.

The editorial freeze lasts from the final dry run (step 4) through cutover verification
(step 5) and legacy reconciliation and deletion (step 6); it ends when step 7 begins,
because lifecycle verification is itself a controlled edit. Owner onboarding starts only
after steps 5–7 are verified.

The migration never creates `siteSettings` or `collectionsPage` (no source documents):
open them in the Studio and the first edit creates the canonical draft.

There is no legacy fallback in the queries by design: a fallback to "the first document
of the type" would resurrect a legacy published document after the canonical one is
unpublished.

### Editorial freeze

Nobody edits, publishes or unpublishes in the Studio, and no other script or import runs
against the dataset, from the final dry run until the cutover deploy is verified and the
legacy documents are reconciled and deleted (steps 4–6). During steps 5–6 the only
permitted writes are the approved reference reassignments and the approved legacy
deletion. The
project currently has one member, so the freeze means the operator alone works in the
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

To be completed in PR 2 Step 3: Vercel Pro setup, usage alerts and spend management;
Vercel Authentication with All Deployments protection; owner Viewer access; Sanity CORS
origins; environment variables and server-only secrets; protection vs Sanity permissions
vs indexing; public dataset limitations; safe contact form testing; launch-time public
access and indexing.
