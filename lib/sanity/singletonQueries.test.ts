// Frontend singleton query checks. Run with: npm test
//
// Singletons must be read by canonical ID through the published perspective:
// selecting "the first document of the type" could let a legacy or duplicate
// document stand in for an unpublished singleton.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SINGLETON_IDS, SINGLETON_TYPES } from './singletons'

// The client module requires a project ID at import time; no request is made.
process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??= 'test'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const queries: typeof import('./queries') = require('./queries')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { client }: typeof import('./client') = require('./client')

const SINGLETON_QUERIES: Record<string, string> = {
  SITE_SETTINGS_QUERY: 'siteSettings',
  NAVIGATION_QUERY: 'navigation',
  HOME_PAGE_QUERY: 'homePage',
  COLLECTIONS_PAGE_QUERY: 'collectionsPage',
  ABOUT_PAGE_QUERY: 'aboutPage',
  CONTACT_PAGE_QUERY: 'contactPage',
  CONTACT_FORM_CONFIG_QUERY: 'contactPage',
}

test('every singleton type has a query using its canonical ID', () => {
  assert.deepEqual([...new Set(Object.values(SINGLETON_QUERIES))].sort(), [...SINGLETON_TYPES].sort())
  for (const [name, type] of Object.entries(SINGLETON_QUERIES)) {
    const query = (queries as Record<string, unknown>)[name]
    assert.equal(typeof query, 'string', name)
    assert.ok((query as string).includes(`_id == "${SINGLETON_IDS[type as keyof typeof SINGLETON_IDS]}"`), name)
  }
})

test('page availability checks canonical IDs', () => {
  assert.match(queries.PAGE_AVAILABILITY_QUERY, /_id == "contactPage"/)
  assert.match(queries.PAGE_AVAILABILITY_QUERY, /_id == "aboutPage"/)
})

test('no query selects a singleton by type alone', () => {
  const all = (Object.values(queries) as unknown[]).filter((v): v is string => typeof v === 'string').join('\n')
  for (const type of SINGLETON_TYPES) {
    assert.doesNotMatch(all, new RegExp(`\\*\\[_type == "${type}"\\]`), type)
  }
})

test('the site client reads published content only, without a token', () => {
  const config = client.config()
  assert.equal(config.perspective, 'published')
  assert.equal(config.token, undefined)
})
