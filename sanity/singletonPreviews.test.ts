import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SINGLETON_TITLES, SINGLETON_TYPES, type SingletonType } from '../lib/sanity/singletons'

type SchemaWithPreview = { name: string; preview?: { select?: unknown; prepare?: (value: Record<string, unknown>) => { title?: unknown } } }

function load(type: SingletonType): SchemaWithPreview {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require(`../schemas/documents/${type}`).default
}

test('every singleton has a distinct, non-empty Vietnamese title', () => {
  const titles = SINGLETON_TYPES.map((t) => SINGLETON_TITLES[t])
  assert.ok(titles.every((t) => t.trim().length > 0))
  assert.equal(new Set(titles).size, titles.length)
})

for (const type of SINGLETON_TYPES) {
  test(`${type} preview shows its fixed title, whatever the content`, () => {
    const schema = load(type)
    assert.equal(schema.name, type)
    assert.ok(schema.preview?.prepare, `${type} must define preview.prepare`)
    assert.equal(schema.preview.select, undefined, `${type} preview must not select content fields`)
    for (const value of [{}, { title: 'raw', mainNav: [{}] }]) {
      assert.deepEqual(schema.preview.prepare(value), { title: SINGLETON_TITLES[type] })
    }
  })
}
