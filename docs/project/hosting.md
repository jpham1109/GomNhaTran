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
6. **Verify:** `npm run -s sanity:inspect` shows the expected IDs and revisions; check the
   site and Studio.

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
3. **Approval** of the reviewed plan (fingerprint) for `--apply`.
4. **Copy and verify:** back up, then
   `npm run -s sanity:migrate-singletons -- --apply --plan <fingerprint>`.
   The script recomputes the plan immediately before writing and stops if any relevant
   revision, target ID or reference changed. It writes all copies in one transaction
   (`create`, which fails if a target exists), verifies each copy's content against its
   source, and reruns the plan (expect 0 creates, 0 blocking issues). Then confirm in
   Studio that each singleton opens the copied content.
5. **Deploy** the application with canonical-ID queries, only after step 4 is verified.
6. **Legacy deletion:** request separate approval listing each legacy ID; confirm no
   references point at it (`sanity:inspect`), back up, then delete.
7. **Lifecycle verification:** publish, unpublish and republish Stores & Contact on
   staging; navigation and `/contact` follow the canonical document within the 60 s
   revalidation window, and no legacy document is ever shown.

Owner onboarding starts only after steps 5–7 are verified.

The migration never creates `siteSettings` or `collectionsPage` (no source documents):
open them in the Studio and the first edit creates the canonical draft.

There is no legacy fallback in the queries by design: a fallback to "the first document
of the type" would resurrect a legacy published document after the canonical one is
unpublished.

---

## Vercel staging, access and launch

To be completed in PR 2 Step 3: Vercel Pro setup, usage alerts and spend management;
Vercel Authentication with All Deployments protection; owner Viewer access; Sanity CORS
origins; environment variables and server-only secrets; protection vs Sanity permissions
vs indexing; public dataset limitations; safe contact form testing; launch-time public
access and indexing.
