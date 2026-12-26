// Studio singleton safeguard checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DocumentActionComponent, TemplateItem } from 'sanity'
import { SINGLETON_TYPES } from '../lib/sanity/singletons'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DISCARD_DISABLED_MESSAGE, documentActions, guardDraftOnlyDiscard, newDocumentOptions } from './singletonGuards'
import { STUDIO_FEATURES } from './studioOptions'

const option = (templateId: string) => ({ id: templateId, templateId, title: templateId, type: 'initialValueTemplateItem' }) as TemplateItem
const action = (name?: string) => Object.assign((() => null) as unknown as DocumentActionComponent, { action: name })
const defaults = ['publish', 'unpublish', 'discardChanges', 'duplicate', 'delete', 'restore'].map(action)
const names = (actions: DocumentActionComponent[]) => actions.map((a) => a.action)
const resolveOptions = newDocumentOptions as unknown as (prev: TemplateItem[], ctx: unknown) => TemplateItem[]

const all = [...SINGLETON_TYPES, 'collection', 'product', 'store'].map(option)

for (const type of ['global', 'structure', 'document'] as const) {
  test(`creation options (${type} context) exclude every singleton, keep collection, product and store`, () => {
    const result = resolveOptions(all, { creationContext: { type } })
    assert.deepEqual(result.map((o) => o.templateId), ['collection', 'product', 'store'])
  })
}

test('singletons keep publish, unpublish, discard and restore; lose duplicate and delete', () => {
  for (const schemaType of SINGLETON_TYPES) {
    assert.deepEqual(names(documentActions(defaults, { schemaType })), ['publish', 'unpublish', 'discardChanges', 'restore'])
  }
})

test('collections and products keep every action', () => {
  for (const schemaType of ['collection', 'product']) {
    assert.deepEqual(names(documentActions(defaults, { schemaType })), names(defaults))
  }
})

test('stores keep publish, unpublish, discard and restore; lose duplicate and delete', () => {
  assert.deepEqual(names(documentActions(defaults, { schemaType: 'store' })), ['publish', 'unpublish', 'discardChanges', 'restore'])
})

test('custom actions without an action name are kept', () => {
  const custom = action(undefined)
  assert.ok(documentActions([custom], { schemaType: 'contactPage' }).includes(custom))
})

// ── "Discard changes" on draft-only singletons ────────────────────────────

/** A stand-in for Sanity's discard action: records calls, returns an enabled description. */
function fakeDiscard() {
  let calls = 0
  const onHandle = () => {}
  const component = Object.assign(
    ((props: unknown) => (calls++, props ? { label: 'Discard changes', tone: 'critical', disabled: false, onHandle, dialog: false } : null)) as unknown as DocumentActionComponent,
    { action: 'discardChanges' as const },
  )
  return { component, onHandle, calls: () => calls }
}

const props = (overrides: Record<string, unknown>) =>
  ({ id: 'homePage', type: 'homePage', draft: { _id: 'drafts.homePage' }, published: null, ready: true, liveEdit: false, ...overrides }) as never

test('singletons: discard is disabled without a known published version (fails closed)', () => {
  for (const state of [
    { published: null },
    { published: undefined },
    { published: {} },
    { published: { _id: '' } },
    { ready: false, published: { _id: 'homePage' } },
    { ready: undefined, published: { _id: 'homePage' } },
  ]) {
    const fake = fakeDiscard()
    const guarded = guardDraftOnlyDiscard(fake.component)
    const result = guarded(props(state)) as { disabled?: boolean; title?: unknown; dialog?: unknown }
    assert.equal(fake.calls(), 1, 'the original hook always runs')
    assert.equal(result.disabled, true, JSON.stringify(state))
    assert.equal(result.title, DISCARD_DISABLED_MESSAGE)
    assert.equal(result.dialog, null)
  }
})

test('singletons: discard is unchanged once a published version exists', () => {
  const fake = fakeDiscard()
  const result = guardDraftOnlyDiscard(fake.component)(props({ published: { _id: 'homePage' } })) as { disabled?: boolean; onHandle?: unknown }
  assert.equal(result.disabled, false)
  assert.equal(result.onHandle, fake.onHandle)
})

test('singletons: a hidden discard action (no draft) stays hidden', () => {
  const fake = fakeDiscard()
  assert.equal(guardDraftOnlyDiscard(fake.component)(null as never), null)
})

test('every singleton gets the guarded discard; stores and other types keep the original', () => {
  for (const schemaType of SINGLETON_TYPES) {
    const discard = documentActions(defaults, { schemaType }).find((a) => a.action === 'discardChanges')!
    assert.notEqual(discard, defaults[2], schemaType)
    assert.equal(discard.action, 'discardChanges', 'action name kept')
  }
  for (const schemaType of ['store', 'collection', 'product']) {
    assert.equal(documentActions(defaults, { schemaType }).find((a) => a.action === 'discardChanges'), defaults[2], schemaType)
  }
})

test('the Draft chip discard entry point is removed: Releases and Scheduled drafts are off', () => {
  assert.deepEqual(STUDIO_FEATURES, { releases: { enabled: false }, scheduledDrafts: { enabled: false } })
  const config = readFileSync(join(__dirname, '../sanity.config.ts'), 'utf8')
  assert.match(config, /\.\.\.STUDIO_FEATURES,/)
  assert.match(config, /actions: withPreviewAction\(documentActions\),/)
  assert.doesNotMatch(config, /releases:|scheduledDrafts:/, 'not overridden in the config')
})
