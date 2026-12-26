// Homepage rendering switch. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOMEPAGE_SOURCE, loadHomepage } from './homepageSource'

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

test('the route and its metadata both go through the switch', () => {
  const source = readFileSync(join(__dirname, '../../app/(site)/page.tsx'), 'utf8')
  // One shared loader reads the document through the switch...
  assert.equal((source.match(/loadHomepage\(HOMEPAGE_SOURCE, getHomePage\)/g) ?? []).length, 1, 'one read, in the shared loader')
  assert.doesNotMatch(source, /getHomePage\(\)/, 'no direct read of the Homepage document')
  // ...and both generateMetadata and the page use it, so they resolve the same content.
  const body = (name: string) => source.slice(source.indexOf(`function ${name}(`)).split(/\n}\n/)[0]
  assert.match(body('generateMetadata'), /loadForRequest\(/)
  assert.match(body('HomePage'), /loadForRequest\(/)
})
