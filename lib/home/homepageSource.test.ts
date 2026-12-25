// Homepage rendering switch. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOMEPAGE_SOURCE, loadHomepage } from './homepageSource'

test('the Homepage renders its fallback until the reviewed PR 5 cutover (current state)', () => {
  assert.equal(HOMEPAGE_SOURCE, 'fallback', 'changing the source is a reviewed cutover: update this test with it')
})

test('in fallback mode the Homepage document is never read, even if published', async () => {
  let calls = 0
  const published = async () => (calls++, { hero: { headline: 'Published by accident' } })
  assert.equal(await loadHomepage('fallback', published), null)
  assert.equal(calls, 0)
  assert.deepEqual(await loadHomepage('homePage', published), { hero: { headline: 'Published by accident' } })
  assert.equal(calls, 1)
})

test('the route and its metadata both go through the switch', () => {
  const source = readFileSync(join(__dirname, '../../app/(site)/page.tsx'), 'utf8')
  assert.equal((source.match(/loadHomepage\(HOMEPAGE_SOURCE, getHomePage\)/g) ?? []).length, 2, 'generateMetadata and the page')
  assert.doesNotMatch(source, /getHomePage\(\)/, 'no direct read of the Homepage document')
})
