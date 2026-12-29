// Homepage rendering switch. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOMEPAGE_SOURCE, loadHomepage, readHomepage } from './homepageSource'

test('the Homepage reads the published CMS document since the reviewed cutover (current state)', () => {
  assert.equal(HOMEPAGE_SOURCE, 'homePage', 'changing the source is a reviewed code change: update this test with it')
})

test('the contact source switches are unchanged by the Homepage cutover', async () => {
  const { BUSINESS_CONTACT_SOURCE, LOCATIONS_SOURCE } = await import('../contact/contentSources')
  assert.equal(LOCATIONS_SOURCE, 'contactPage')
  assert.equal(BUSINESS_CONTACT_SOURCE, 'contactPage')
})

test('in fallback mode (the rollback setting) the Homepage document is never read, even if published', async () => {
  let calls = 0
  const published = async () => (calls++, { hero: { headline: 'Published by accident' } })
  assert.equal(await loadHomepage('fallback', published), null)
  assert.equal(calls, 0)
  assert.deepEqual(await loadHomepage('homePage', published), { hero: { headline: 'Published by accident' } })
  assert.equal(calls, 1)
})

test('readHomepage applies the switch to any reader, and reads stores only with a document', async () => {
  const calls: string[] = []
  const reader = { page: async () => (calls.push('page'), { hero: {} }), stores: async () => (calls.push('stores'), ['a']) }
  assert.deepEqual(await readHomepage('fallback', reader), { page: null, stores: [] })
  assert.deepEqual(calls, [])
  assert.deepEqual(await readHomepage('homePage', reader), { page: { hero: {} }, stores: ['a'] })
  assert.deepEqual(calls, ['page', 'stores'])
  const empty = { page: async () => null, stores: async () => assert.fail('no stores without a document') }
  assert.deepEqual(await readHomepage('homePage', empty), { page: null, stores: [] })
})

test('the route and its metadata both go through the switch', () => {
  const source = readFileSync(join(__dirname, '../../app/(site)/page.tsx'), 'utf8')
  // One shared loader reads the document through the switch, published or
  // (in preview) draft...
  assert.match(source, /const PUBLISHED = \{ page: getHomePage, stores: getStores \}/)
  assert.match(source, /preview \? readDraftHomepage\(\) : readHomepage\(HOMEPAGE_SOURCE, PUBLISHED\)/)
  assert.match(source, /if \(reader\) return await readHomepage\(HOMEPAGE_SOURCE, reader\)/)
  assert.equal((source.match(/readHomepage\(/g) ?? []).length, 2, 'published and draft reads only')
  assert.doesNotMatch(source, /loadHomepage\(|getHomePage\(\)|getStores\(\)/, 'no direct read of the Homepage document or stores')
  // ...and both generateMetadata and the page use it, so they resolve the same content.
  const body = (name: string) => source.slice(source.indexOf(`function ${name}(`)).split(/\n}\n/)[0]
  assert.match(body('generateMetadata'), /loadForRequest\(/)
  assert.match(body('HomePage'), /loadForRequest\(/)
})
