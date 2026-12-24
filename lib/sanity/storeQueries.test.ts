// Store query checks: one shared query, published content only, same
// eligibility and order as lib/stores/stores.ts. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { MISSING_DISPLAY_ORDER } from '../stores/stores'

process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??= 'test'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const queries: typeof import('./queries') = require('./queries')

const compact = (s: string) => s.replace(/\s+/g, ' ')

test('STORES_QUERY filters to visible, owner-confirmed stores with a slug', () => {
  const q = compact(queries.STORES_QUERY)
  assert.match(q, /\*\[_type == "store" && websiteVisible == true && ownerConfirmed == true && defined\(slug\.current\)\]/)
})

test('STORES_QUERY orders by displayOrder (missing last), name, _id', () => {
  assert.match(
    compact(queries.STORES_QUERY),
    new RegExp(`\\| order\\(coalesce\\(displayOrder, ${MISSING_DISPLAY_ORDER}\\) asc, name asc, _id asc\\)`),
  )
})

test('STORES_QUERY never reads drafts or other perspectives', () => {
  const q = queries.STORES_QUERY
  assert.doesNotMatch(q, /drafts\.|perspective|path\(/)
})

test('only lib/sanity/queries.ts queries Store documents', () => {
  const root = join(__dirname, '../..')
  const offenders: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (['node_modules', '.next', '.git', 'v0-import', 'backups'].includes(name)) continue
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (/\.(t|j)sx?$/.test(name) && !/\.test\./.test(name)) {
        if (/_type\s*==\s*["']store["']/.test(readFileSync(path, 'utf8'))) offenders.push(relative(root, path))
      }
    }
  }
  walk(root)
  // The Studio structure lists stores for editors (not site output).
  assert.deepEqual(offenders.sort(), ['lib/sanity/queries.ts', 'sanity/structure.ts', 'schemas/documents/store.ts'])
})
