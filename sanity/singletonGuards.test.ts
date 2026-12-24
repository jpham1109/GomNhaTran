// Studio singleton safeguard checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DocumentActionComponent, TemplateItem } from 'sanity'
import { SINGLETON_TYPES } from '../lib/sanity/singletons'
import { documentActions, newDocumentOptions } from './singletonGuards'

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
