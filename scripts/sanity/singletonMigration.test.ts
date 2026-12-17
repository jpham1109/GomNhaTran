// Singleton migration planning checks. Run with: npm run test:migration

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyBlocker, content, planSingletonMigration as plan, verifyMigration, type MigrationEnv, type RawDoc } from './singletonMigration'

const ENV: MigrationEnv = { projectId: 'proj1', dataset: 'production' }
const planSingletonMigration = (docs: RawDoc[], env: MigrationEnv = ENV) => plan(docs, env)
const freeze = { freezeConfirmed: true }

const img = (key: string) => ({ _key: key, _type: 'imageWithAlt', asset: { _type: 'image', asset: { _type: 'reference', _ref: 'image-abc-10x10-jpg' } } })
const asset: RawDoc = { _id: 'image-abc-10x10-jpg', _type: 'sanity.imageAsset', _rev: 'a1' }

function doc(_id: string, _type: string, fields: Record<string, unknown> = {}, _rev = `rev-${_id}`): RawDoc {
  return { _id, _type, _rev, _createdAt: '2026-03-13T00:00:00Z', _updatedAt: '2026-03-13T00:00:00Z', ...fields }
}

// Mirrors the production dataset inspected on 2026-12-16 (values replaced).
const current = (): RawDoc[] => [
  asset,
  doc('drafts.aaa', 'aboutPage', { hero: { title: 'About' } }),
  doc('drafts.hhh', 'homePage', { hero: { title: 'Home', image: img('h1') }, aboutTeaser: { body: 'x' } }),
  doc('drafts.nnn', 'navigation', { mainNav: [{ _key: 'k1', _type: 'navItem', label: 'Collections', link: { linkType: 'page', page: 'collections' } }] }),
  doc('ccc', 'contactPage', { headline: 'Visit', locations: [{ _key: 'l1', name: 'Store' }] }),
  doc('group.x', 'system.group'),
]

// Simulates committing the plan's creates.
function applied(docs: RawDoc[]): RawDoc[] {
  const plan = planSingletonMigration(docs)
  return [...docs, ...plan.actions.map((a) => ({ ...a.document, _rev: `new-${a.targetId}` }))]
}

const statusOf = (docs: RawDoc[]) => Object.fromEntries(planSingletonMigration(docs).types.map((t) => [t.type, t.status]))

test('current dataset: copies the three drafts and the published contact page, nothing else', () => {
  const plan = planSingletonMigration(current())
  assert.deepEqual(plan.blocking, [])
  assert.deepEqual(
    plan.actions.map((a) => [a.sourceId, a.targetId, a.state]),
    [
      ['drafts.nnn', 'drafts.navigation', 'draft'],
      ['drafts.hhh', 'drafts.homePage', 'draft'],
      ['drafts.aaa', 'drafts.aboutPage', 'draft'],
      ['ccc', 'contactPage', 'published'],
    ],
  )
  assert.equal(statusOf(current()).siteSettings, 'no-source')
  assert.equal(statusOf(current()).collectionsPage, 'no-source')
})

test('draft-only sources stay drafts (no published copy is created)', () => {
  const plan = planSingletonMigration(current())
  const home = plan.actions.filter((a) => a.type === 'homePage')
  assert.deepEqual(home.map((a) => a.targetId), ['drafts.homePage'])
})

test('copies preserve every authored field, reference and array _key; system fields are dropped', () => {
  const docs = current()
  const plan = planSingletonMigration(docs)
  for (const action of plan.actions) {
    const source = docs.find((d) => d._id === action.sourceId)!
    const { _id, ...rest } = action.document
    assert.equal(_id, action.targetId)
    assert.deepEqual(rest, (({ _id: _, ...r }) => r)(content(source) as RawDoc))
    assert.equal('_rev' in action.document || '_createdAt' in action.document || '_updatedAt' in action.document, false)
  }
  const home = plan.actions.find((a) => a.targetId === 'drafts.homePage')!.document as unknown as { hero: { image: { _key: string; asset: { asset: { _ref: string } } } } }
  assert.equal(home.hero.image._key, 'h1')
  assert.equal(home.hero.image.asset.asset._ref, 'image-abc-10x10-jpg')
})

test('published and draft states are copied independently', () => {
  const docs = [asset, doc('ppp', 'homePage', { v: 'published' }), doc('drafts.ppp', 'homePage', { v: 'draft' })]
  const actions = planSingletonMigration(docs).actions
  assert.deepEqual(actions.map((a) => [a.targetId, (a.document as unknown as { v: string }).v]), [
    ['homePage', 'published'],
    ['drafts.homePage', 'draft'],
  ])
})

test('only ever plans creates at canonical IDs; legacy documents are never targeted', () => {
  const plan = planSingletonMigration(current())
  for (const a of plan.actions) {
    assert.ok(a.targetId === a.type || a.targetId === `drafts.${a.type}`)
    assert.notEqual(a.targetId, a.sourceId)
  }
})

test('rerun after applying is idempotent: nothing to copy, nothing blocking', () => {
  const after = applied(current())
  const plan = planSingletonMigration(after)
  assert.deepEqual(plan.actions, [])
  assert.deepEqual(plan.blocking, [])
  const contact = plan.types.find((t) => t.type === 'contactPage')
  assert.ok(contact?.status === 'migrate' && contact.alreadyCopied.includes('published'))
})

test('partially applied run copies only the missing state', () => {
  const docs = [asset, doc('ppp', 'homePage', { v: 1 }), doc('drafts.ppp', 'homePage', { v: 2 }), doc('homePage', 'homePage', { v: 1 })]
  const plan = planSingletonMigration(docs)
  assert.deepEqual(plan.blocking, [])
  assert.deepEqual(plan.actions.map((a) => a.targetId), ['drafts.homePage'])
})

test('duplicate legacy documents are ambiguous and block the run', () => {
  const docs = [...current(), doc('ddd', 'contactPage', { headline: 'Other' })]
  const plan = planSingletonMigration(docs)
  assert.equal(statusOf(docs).contactPage, 'conflict')
  assert.match(plan.blocking.join('\n'), /contactPage: ambiguous/)
})

test('a canonical ID used by another type blocks the run', () => {
  const docs = [...current(), doc('drafts.contactPage', 'product')]
  assert.match(planSingletonMigration(docs).blocking.join('\n'), /canonical ID drafts\.contactPage is used by a "product"/)
})

test('a canonical document with different content blocks the run', () => {
  const docs = [...current(), doc('contactPage', 'contactPage', { headline: 'Edited' })]
  assert.match(planSingletonMigration(docs).blocking.join('\n'), /contactPage exists with different content/)
})

test('a canonical state with no legacy counterpart blocks the run', () => {
  const docs = [...current(), doc('drafts.contactPage', 'contactPage', { headline: 'New draft' })]
  assert.match(planSingletonMigration(docs).blocking.join('\n'), /no draft version/)
})

test('release versions block the run', () => {
  const docs = [...current(), doc('versions.rABC.ccc', 'contactPage')]
  assert.match(planSingletonMigration(docs).blocking.join('\n'), /release versions exist/)
})

test('documents already at canonical IDs are left alone', () => {
  const docs = [asset, doc('siteSettings', 'siteSettings', { siteTitle: 'x' })]
  assert.equal(statusOf(docs).siteSettings, 'canonical')
  assert.deepEqual(planSingletonMigration(docs).actions, [])
})

test('references to legacy IDs are reported for reassignment', () => {
  const docs = [...current(), doc('nav2', 'product', { link: { linkType: 'internal', internalLink: { _type: 'reference', _ref: 'ccc' } } })]
  assert.deepEqual(planSingletonMigration(docs).incomingReferences, [{ fromId: 'nav2', path: 'link.internalLink', ref: 'ccc' }])
})

test('a published copy with a reference that would not resolve blocks the run', () => {
  const docs = [doc('ccc', 'contactPage', { image: { _type: 'image', asset: { _type: 'reference', _ref: 'image-missing' } } })]
  assert.match(planSingletonMigration(docs).blocking.join('\n'), /references missing document image-missing/)
})

test('a draft copy with an unresolved reference is reported, not blocking', () => {
  const docs = [doc('drafts.hhh', 'homePage', { image: { _type: 'image', asset: { _type: 'reference', _ref: 'image-missing' } } })]
  const plan = planSingletonMigration(docs)
  assert.deepEqual(plan.blocking, [])
  assert.equal(plan.draftDanglingReferences.length, 1)
})

test('fingerprint is stable, and changes when a relevant revision changes', () => {
  const a = planSingletonMigration(current()).fingerprint
  assert.equal(planSingletonMigration(current()).fingerprint, a)
  const edited = current().map((d) => (d._id === 'ccc' ? { ...d, _rev: 'edited' } : d))
  assert.notEqual(planSingletonMigration(edited).fingerprint, a)
  const targetTaken = [...current(), doc('drafts.siteSettings', 'siteSettings')]
  assert.notEqual(planSingletonMigration(targetTaken).fingerprint, a)
})

test('fingerprint ignores unrelated documents', () => {
  const a = planSingletonMigration(current()).fingerprint
  assert.equal(planSingletonMigration([...current(), doc('p1', 'product')]).fingerprint, a)
})

test('apply refuses without the freeze, a missing or mismatched fingerprint, a concurrent change, or blocking issues', () => {
  const p = planSingletonMigration(current())
  assert.equal(applyBlocker(p.fingerprint, p, p, freeze), null)
  assert.match(applyBlocker(p.fingerprint, p, p, { freezeConfirmed: false })!, /editorial freeze/)
  assert.match(applyBlocker(undefined, p, p, freeze)!, /no --plan/)
  assert.match(applyBlocker('0000000000000000', p, p, freeze)!, /does not match/)
  const changed = planSingletonMigration(current().map((d) => (d._id === 'ccc' ? { ...d, _rev: 'edited' } : d)))
  assert.match(applyBlocker(p.fingerprint, p, changed, freeze)!, /changed while preparing/)
  const conflicted = planSingletonMigration([...current(), doc('ddd', 'contactPage')])
  assert.match(applyBlocker(conflicted.fingerprint, conflicted, conflicted, freeze)!, /blocking/)
  const done = planSingletonMigration(applied(current()))
  assert.match(applyBlocker(done.fingerprint, done, done, freeze)!, /nothing to copy/)
})

test('a fingerprint reviewed for another project or dataset does not authorise this one', () => {
  const reviewed = planSingletonMigration(current()).fingerprint
  const otherDataset = planSingletonMigration(current(), { ...ENV, dataset: 'staging' })
  const otherProject = planSingletonMigration(current(), { ...ENV, projectId: 'proj2' })
  assert.notEqual(otherDataset.fingerprint, reviewed)
  assert.notEqual(otherProject.fingerprint, reviewed)
  assert.match(applyBlocker(reviewed, otherDataset, otherDataset, freeze)!, /does not match/)
})

test('the fingerprint changes when planned operations or copy content change', () => {
  const reviewed = planSingletonMigration(current()).fingerprint
  // Same revisions, different content (fingerprint must not rely on _rev alone).
  const sameRevNewContent = current().map((d) => (d._id === 'ccc' ? { ...d, headline: 'Changed' } : d))
  assert.notEqual(planSingletonMigration(sameRevNewContent).fingerprint, reviewed)
  // A state already copied changes the planned operations.
  const partlyDone = [...current(), { ...content(current().find((d) => d._id === 'ccc')!), _id: 'contactPage', _rev: 'x' } as RawDoc]
  assert.notEqual(planSingletonMigration(partlyDone).fingerprint, reviewed)
  // A new reference finding changes it too.
  const referenced = [...current(), doc('p1', 'product', { link: { _type: 'reference', _ref: 'ccc' } })]
  assert.notEqual(planSingletonMigration(referenced).fingerprint, reviewed)
})

test('the fingerprint does not depend on snapshot order', () => {
  assert.equal(planSingletonMigration([...current()].reverse()).fingerprint, planSingletonMigration(current()).fingerprint)
})

test('a published/draft pair with different document types blocks the run', () => {
  const docs = [asset, doc('ccc', 'contactPage', { headline: 'Visit' }), doc('drafts.ccc', 'product', { title: 'x' })]
  const p = planSingletonMigration(docs)
  assert.match(p.blocking.join('\n'), /legacy draft drafts\.ccc is a "product" document, not "contactPage"/)
  assert.deepEqual(p.actions, [])
  // Also when the published document is the mismatched one.
  const flipped = [asset, doc('ccc', 'product'), doc('drafts.ccc', 'contactPage', { headline: 'Visit' })]
  assert.match(planSingletonMigration(flipped).blocking.join('\n'), /legacy published ccc is a "product" document/)
})

test('references from a planned copy to another legacy ID are reported, not rewritten', () => {
  const docs = current().map((d) =>
    d._id === 'drafts.nnn'
      ? { ...d, mainNav: [{ _key: 'k2', _type: 'navItem', label: 'Contact', link: { linkType: 'internal', internalLink: { _type: 'reference', _ref: 'ccc' } } }] }
      : d,
  )
  const p = planSingletonMigration(docs)
  assert.deepEqual(p.blocking, [])
  assert.deepEqual(p.incomingReferences, [])
  assert.deepEqual(p.copyReferencesToLegacy, [{ fromId: 'drafts.navigation', path: 'mainNav[_key=="k2"].link.internalLink', ref: 'ccc' }])
  const copy = p.actions.find((a) => a.targetId === 'drafts.navigation')!.document as unknown as { mainNav: { link: { internalLink: { _ref: string } } }[] }
  assert.equal(copy.mainNav[0].link.internalLink._ref, 'ccc')
})

test('verification passes when copies match and sources are unchanged', () => {
  const p = planSingletonMigration(current())
  assert.deepEqual(verifyMigration(p, applied(current())), [])
})

test('verification fails when a source was edited during the migration', () => {
  const p = planSingletonMigration(current())
  const after = applied(current()).map((d) => (d._id === 'ccc' ? { ...d, _rev: 'concurrent', headline: 'Edited' } : d))
  const failures = verifyMigration(p, after).join('\n')
  assert.match(failures, /ccc: source revision changed during the migration \(rev-ccc → concurrent\)/)
  assert.match(failures, /ccc: source content changed/)
})

test('verification fails when a source revision changed even with identical content', () => {
  const p = planSingletonMigration(current())
  const after = applied(current()).map((d) => (d._id === 'drafts.hhh' ? { ...d, _rev: 'touched' } : d))
  assert.match(verifyMigration(p, after).join('\n'), /drafts\.hhh: source revision changed/)
})

test('verification fails when a copy is missing, has the wrong type or differs', () => {
  const p = planSingletonMigration(current())
  const missing = applied(current()).filter((d) => d._id !== 'drafts.homePage')
  assert.match(verifyMigration(p, missing).join('\n'), /drafts\.homePage: copy is missing/)
  const wrong = applied(current()).map((d) => (d._id === 'contactPage' ? { ...d, _type: 'product' } : d))
  assert.match(verifyMigration(p, wrong).join('\n'), /contactPage: copy has type "product"/)
  const differs = applied(current()).map((d) => (d._id === 'drafts.aboutPage' ? { ...d, hero: { title: 'Other' } } : d))
  assert.match(verifyMigration(p, differs).join('\n'), /drafts\.aboutPage: copy content differs/)
})

test('verification fails when the transaction did not land (rerun still has work)', () => {
  const p = planSingletonMigration(current())
  assert.match(verifyMigration(p, current()).join('\n'), /rerun plan still has 4 create/)
})
