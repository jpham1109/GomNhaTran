/**
 * Copies legacy random-ID singleton documents to their canonical IDs.
 * Planning rules and guarantees: ./singletonMigration.ts. Never patches,
 * unpublishes or deletes a legacy document.
 *
 * Dry run (default; reads only):
 *   npx sanity exec scripts/sanity/migrate-singleton-ids.ts --with-user-token
 *
 * Apply (after the dry run has been reviewed and approved):
 *   npx sanity exec scripts/sanity/migrate-singleton-ids.ts --with-user-token -- --apply --plan <fingerprint>
 *
 * `--plan` must be the fingerprint printed by the reviewed dry run. The plan is
 * recomputed immediately before writing; if any relevant document changed
 * since the dry run the fingerprint differs and nothing is written. All copies
 * are written in one transaction with `create`, which fails if the target ID
 * already exists, so a concurrent write can't be overwritten.
 *
 * Output lists IDs, revisions, field names and content hashes only, never
 * field values or credentials. Uses the CLI login session (--with-user-token),
 * the raw perspective (published, drafts and release versions) and no CDN.
 */

import { getCliClient } from 'sanity/cli'
import { applyBlocker, contentHash, planSingletonMigration, type MigrationPlan, type RawDoc } from './singletonMigration'

const client = getCliClient({ apiVersion: '2025-02-19' }).withConfig({ perspective: 'raw', useCdn: false })

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const planArg = args.includes('--plan') ? args[args.indexOf('--plan') + 1] : undefined

const short = (hash: string) => hash.slice(0, 12)

async function snapshot() {
  return client.fetch<RawDoc[]>('*')
}

function report(plan: MigrationPlan) {
  console.log('== Plan by singleton type ==')
  for (const t of plan.types) {
    switch (t.status) {
      case 'no-source':
        console.log(`  ${t.type}: no document; initialise it in the Studio (not created by this script)`)
        break
      case 'canonical':
        console.log(`  ${t.type}: already at its canonical ID; nothing to copy`)
        break
      case 'conflict':
        console.log(`  ${t.type}: CONFLICT`)
        for (const r of t.reasons) console.log(`      - ${r}`)
        break
      case 'migrate':
        console.log(`  ${t.type}: legacy ${t.legacyId}`)
        for (const state of t.alreadyCopied) console.log(`      ${state.padEnd(9)} already copied (identical content); skipped`)
        for (const a of t.actions) {
          console.log(`      ${a.state.padEnd(9)} create ${a.targetId}  from ${a.sourceId} rev ${a.sourceRev}`)
          console.log(`                content ${short(a.contentHash)}  fields: ${a.fields.join(', ') || '(none)'}`)
        }
        if (!t.actions.length && !t.alreadyCopied.length) console.log('      nothing to copy')
        break
    }
  }

  console.log('\n== References to legacy IDs (reassign before deleting a legacy document) ==')
  if (!plan.incomingReferences.length) console.log('  none')
  for (const r of plan.incomingReferences) console.log(`  ${r.fromId} ${r.path} → ${r.ref}`)

  console.log('\n== Unresolved references in draft copies (allowed in drafts) ==')
  if (!plan.draftDanglingReferences.length) console.log('  none')
  for (const r of plan.draftDanglingReferences) console.log(`  ${r.fromId} ${r.path} → ${r.ref}`)

  console.log('\n== Blocking issues ==')
  if (!plan.blocking.length) console.log('  none')
  for (const b of plan.blocking) console.log(`  - ${b}`)
  if (plan.blocking.length) {
    console.log(
      '\n  Note: once the migration has run, edits at canonical IDs are expected and are reported\n' +
        '  as conflicts here. This script is for the one-time copy only.',
    )
  }

  console.log(`\nWrites planned: ${plan.actions.length} create(s); legacy documents untouched.`)
  console.log(`Plan fingerprint: ${plan.fingerprint}`)
}

async function main() {
  const { projectId, dataset } = client.config()
  console.log(`Project ${projectId} · dataset ${dataset} · perspective raw · CDN off`)
  console.log(`Mode: ${apply ? 'APPLY' : 'dry run (no writes)'}\n`)

  const plan = planSingletonMigration(await snapshot())
  report(plan)

  if (plan.blocking.length) {
    console.error('\nStopped: resolve the blocking issues above. Nothing was written.')
    process.exit(1)
  }
  if (!plan.actions.length) {
    console.log('\nNothing to do.')
    return
  }
  if (!apply) {
    console.log('\nDry run only. After review and approval, apply with:')
    console.log(`  npx sanity exec scripts/sanity/migrate-singleton-ids.ts --with-user-token -- --apply --plan ${plan.fingerprint}`)
    return
  }
  // Recheck immediately before writing (revisions, target availability, references).
  const recheck = planSingletonMigration(await snapshot())
  const blocker = applyBlocker(planArg, plan, recheck)
  if (blocker) {
    console.error(`\nStopped: ${blocker}. Nothing was written.`)
    process.exit(1)
  }

  const tx = client.transaction()
  for (const action of recheck.actions) tx.create(action.document)
  const result = await tx.commit({ visibility: 'sync', autoGenerateArrayKeys: false })
  console.log(`\nCommitted transaction ${result.transactionId}: ${recheck.actions.length} document(s) created.`)

  // Verify each copy against its source.
  console.log('\n== Verification ==')
  let ok = true
  for (const action of recheck.actions) {
    const [copy, source] = await Promise.all([
      client.getDocument<RawDoc>(action.targetId),
      client.getDocument<RawDoc>(action.sourceId),
    ])
    const matches = !!copy && !!source && contentHash(copy) === action.contentHash && contentHash(source) === action.contentHash
    ok &&= matches
    console.log(`  ${action.targetId}: ${matches ? 'identical to source' : 'MISMATCH'}${source?._rev === action.sourceRev ? '' : ' (source revision changed)'}`)
  }
  const after = planSingletonMigration(await snapshot())
  console.log(`  Rerun plan: ${after.actions.length} create(s), ${after.blocking.length} blocking issue(s)`)
  ok &&= after.actions.length === 0 && after.blocking.length === 0
  if (!ok) {
    console.error('\nVerification failed; investigate before deploying canonical-ID queries.')
    process.exit(1)
  }
  console.log('\nVerified. Legacy documents are unchanged and remain until their deletion is separately approved.')
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
