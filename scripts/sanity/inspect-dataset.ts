// Read-only dataset inspection. Prints document IDs, types, revisions, field
// names and reference paths only — never field values or credentials.
//
//   npx sanity exec scripts/sanity/inspect-dataset.ts --with-user-token
//
// Uses the CLI login session (no token is stored or printed), the raw
// perspective (published, drafts and release versions) and no CDN.

import { getCliClient } from 'sanity/cli'
import { SINGLETON_TYPES } from '../../lib/sanity/singletons'
import { baseId, findReferences } from './singletonMigration'

type Doc = { _id: string; _type: string; _rev: string; _updatedAt: string; [key: string]: unknown }

const client = getCliClient({ apiVersion: '2025-02-19' }).withConfig({
  perspective: 'raw',
  useCdn: false,
})

function state(id: string) {
  if (id.startsWith('drafts.')) return 'draft'
  if (id.startsWith('versions.')) return `version:${id.split('.')[1]}`
  return 'published'
}

async function main() {
  const { projectId, dataset } = client.config()
  console.log(`Project ${projectId} · dataset ${dataset} · perspective raw · CDN off\n`)

  const docs = await client.fetch<Doc[]>('*')
  const byId = new Map(docs.map((d) => [d._id, d]))

  // Counts by type and state
  const counts = new Map<string, Record<string, number>>()
  for (const d of docs) {
    const c = counts.get(d._type) ?? {}
    c[state(d._id)] = (c[state(d._id)] ?? 0) + 1
    counts.set(d._type, c)
  }
  console.log(`== ${docs.length} documents by type ==`)
  for (const [type, c] of [...counts].sort()) console.log(`  ${type.padEnd(22)} ${JSON.stringify(c)}`)

  // Singleton candidates
  console.log('\n== Singleton candidates ==')
  for (const type of SINGLETON_TYPES) {
    const ofType = docs.filter((d) => d._type === type)
    const groups = [...new Set(ofType.map((d) => baseId(d._id)))]
    const canonicalTaken = byId.has(type) || byId.has(`drafts.${type}`)
    const otherTypeAtCanonical = [byId.get(type), byId.get(`drafts.${type}`)].find((d) => d && d._type !== type)
    const verdict =
      groups.length === 0 ? 'none — initialise empty at canonical ID'
      : otherTypeAtCanonical ? `CONFLICT — canonical ID used by ${otherTypeAtCanonical._type}`
      : groups.length > 1 ? 'AMBIGUOUS — several source documents'
      : groups[0] === type ? 'already canonical'
      : 'single source — migrate'
    console.log(`  ${type} (canonical "${type}"${canonicalTaken ? ', exists' : ', free'}): ${verdict}`)
    for (const d of ofType) {
      const fields = Object.keys(d).filter((k) => !k.startsWith('_'))
      console.log(`    ${state(d._id).padEnd(9)} ${d._id}  rev ${d._rev}  updated ${d._updatedAt}  fields: ${fields.join(', ') || '(none)'}`)
    }
  }

  // Incoming references to singleton documents (any state)
  const singletonIds = new Set(
    docs.filter((d) => (SINGLETON_TYPES as readonly string[]).includes(d._type)).map((d) => baseId(d._id)),
  )
  console.log('\n== References to singleton documents ==')
  let incoming = 0
  for (const d of docs) {
    for (const r of findReferences(d)) {
      if (!singletonIds.has(r.ref)) continue
      incoming++
      const target = byId.get(r.ref) ? 'published' : byId.get(`drafts.${r.ref}`) ? 'draft only' : 'missing'
      console.log(`  ${d._id} (${d._type}) ${r.path} → ${r.ref} [target ${target}${r.weak ? ', weak' : ''}]`)
    }
  }
  if (!incoming) console.log('  none')

  // All references, for dangling-reference awareness
  console.log('\n== All references ==')
  let total = 0
  for (const d of docs) {
    for (const r of findReferences(d)) {
      total++
      const target = byId.has(r.ref) ? 'ok' : byId.has(`drafts.${r.ref}`) ? 'draft only' : 'MISSING'
      console.log(`  ${d._id} ${r.path} → ${r.ref} [${target}${r.weak ? ', weak' : ''}]`)
    }
  }
  if (!total) console.log('  none')
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
