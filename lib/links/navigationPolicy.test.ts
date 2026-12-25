// Navigation policy checks. Run with: npm run test:navigation
// (node:test, with TypeScript loaded through tsx, which ships with the Sanity CLI.)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { PageAvailability, SanityLink, SanityNavItem } from '../sanity/types'
import { isNavigable, navigableItems, renderableCta } from './navigationPolicy'

const published: PageAvailability = { contactPage: true, aboutPage: true }
const unpublished: PageAvailability = { contactPage: false, aboutPage: false }

const external = (href: string): SanityLink => ({ linkType: 'external', internalLink: null, href })
const internal = (_type: string, slug: string | null = null) =>
  ({ linkType: 'internal', internalLink: { _type, slug }, href: null }) as SanityLink
const sitePage = (page: string) => ({ linkType: 'page', internalLink: null, page, href: null }) as SanityLink
// Malformed CMS input: values the types rule out but the dataset can still contain.
const malformed = (value: unknown) => value as SanityLink

// Silence resolveLink's development warnings for deliberately broken input.
const warn = console.warn
test.before(() => {
  console.warn = () => {}
})
test.after(() => {
  console.warn = warn
})

const cases: [name: string, link: SanityLink | null | undefined, availability: PageAvailability, expected: boolean][] = [
  // Internal documents
  ['contact page, published', internal('contactPage'), published, true],
  ['contact page, unpublished', internal('contactPage'), unpublished, false],
  ['about page (Our Story) is hidden even when published', internal('aboutPage'), published, false],
  ['collection document is hidden', internal('collection', 'waisted-mugs'), published, false],
  ['product document is hidden', internal('product', 'celadon-cup'), published, false],
  ['reference to an unpublished document', malformed({ linkType: 'internal', internalLink: null, href: null }), published, false],
  ['unsupported document type', internal('blogPost', 'news'), published, false],

  // Site pages
  ['collections site page is hidden', sitePage('collections'), published, false],
  ['unknown site page', sitePage('nope'), published, false],
  ['site page with no key', malformed({ linkType: 'page', internalLink: null, page: null, href: null }), published, false],

  // External URLs
  ['social link', external('https://instagram.com/gomnhatran'), unpublished, true],
  ['mailto link', external('mailto:hello@gomnhatran.com'), unpublished, true],
  ['tel link', external('tel:+84000000000'), unpublished, true],
  ['javascript: URL', external('javascript:alert(1)'), published, false],
  ['relative path entered as external', external('/collections'), published, false],
  ['empty external URL', external(''), published, false],

  // First-party URLs entered as External cannot bypass the policy
  ['first-party hidden route', external('https://gomnhatran.com/collections'), published, false],
  ['first-party www subdomain', external('https://www.gomnhatran.com/products/celadon-cup'), published, false],
  ['first-party staging subdomain', external('https://staging.gomnhatran.com/about'), published, false],
  ['first-party uppercase host', external('HTTPS://GOMNHATRAN.COM/about'), published, false],
  ['first-party http', external('http://gomnhatran.com/'), published, false],
  ['first-party available route is still not allowed as External', external('https://gomnhatran.com/contact'), published, false],
  ['look-alike domain is external', external('https://notgomnhatran.com/collections'), published, true],
  ['first-party name in path only is external', external('https://example.com/gomnhatran.com'), published, true],

  // Malformed link objects
  ['null link', null, published, false],
  ['undefined link', undefined, published, false],
  ['non-object link', malformed('https://instagram.com'), published, false],
  ['unrecognised link type', malformed({ linkType: 'email', href: 'mailto:a@b.co' }), published, false],
  ['missing link type', malformed({ href: 'https://instagram.com' }), published, false],
  ['internal reference that is not an object', malformed({ linkType: 'internal', internalLink: 'contactPage', href: null }), published, false],
]

for (const [name, link, availability, expected] of cases) {
  test(`isNavigable: ${name}`, () => {
    assert.equal(isNavigable(link, availability), expected)
  })
}

test('navigableItems drops malformed and disallowed entries, keeps order', () => {
  const contact: SanityNavItem = { _key: 'c', label: 'Stores & Contact', link: internal('contactPage') }
  const social: SanityNavItem = { _key: 's', label: 'Instagram', link: external('https://instagram.com/gomnhatran') }
  const items = [
    null,
    undefined,
    social,
    { _key: 'n', label: 'No link', link: null },
    { _key: 'e', label: '   ', link: internal('contactPage') },
    { _key: 'l', link: internal('contactPage') },
    { _key: 'h', label: 'Collections', link: external('https://gomnhatran.com/collections') },
    contact,
  ] as unknown as SanityNavItem[]

  assert.deepEqual(navigableItems(items, published), [social, contact])
  assert.deepEqual(navigableItems(items, unpublished), [social])
})

test('navigableItems tolerates a missing or non-array list', () => {
  assert.deepEqual(navigableItems(null, published), [])
  assert.deepEqual(navigableItems(undefined, published), [])
  assert.deepEqual(navigableItems({} as unknown as SanityNavItem[], published), [])
})

test('mayLinkToPage is the navigation rule, shared with store links', async () => {
  const { mayLinkToPage } = await import('./navigationPolicy')
  assert.equal(mayLinkToPage('contactPage', { contactPage: true, aboutPage: false }), true)
  assert.equal(mayLinkToPage('contactPage', { contactPage: false, aboutPage: true }), false)
  assert.equal(mayLinkToPage('contactPage', null), false)
  assert.equal(mayLinkToPage('contactPage', { contactPage: 'true' } as never), false, 'only a real true counts')
  assert.equal(mayLinkToPage('aboutPage', { contactPage: true, aboutPage: true }), false, 'hidden by product decision')
  assert.equal(mayLinkToPage('unknown' as never, { contactPage: true, aboutPage: true }), false)
})

test('renderableCta: only complete, safe, available CTAs with a label within the limit', () => {
  const cta = (link: SanityLink, label = 'Liên hệ') => ({ _type: 'cta', label, link })
  const contact = internal('contactPage')
  assert.deepEqual(renderableCta(cta(contact, '  Liên hệ '), published), { label: 'Liên hệ', link: contact })
  assert.notEqual(renderableCta(cta(external('https://example.com')), unpublished), null)
  for (const [name, value, availability] of [
    ['absent', { _type: 'cta', link: { linkType: 'internal' } }, published],
    ['no label', { link: contact }, published],
    ['label too long', cta(contact, 'x'.repeat(31)), published],
    ['unsafe URL', cta(external('javascript:alert(1)')), published],
    ['first-party URL', cta(external('https://gomnhatran.com/about')), published],
    ['unpublished destination', cta(contact), unpublished],
    ['hidden by policy', cta(internal('aboutPage')), published],
    ['unknown projected type', cta(internal('blogPost', 'x')), published],
    ['raw reference (not projected)', cta(malformed({ linkType: 'internal', internalLink: { _type: 'reference', _ref: 'contactPage' } })), published],
    ['availability unknown', cta(contact), null],
    ['malformed', 'cta', published],
  ] as const) {
    assert.equal(renderableCta(value, availability as PageAvailability | null), null, name)
  }
})
