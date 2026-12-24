// Contact locations source transition and store rendering checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import StoreLocations from '../../components/sections/StoreLocations'
import { WEEKDAYS } from '../stores/openingHours'
import { selectPublicStores, storeHref, type StoreRecord } from '../stores/stores'
import { LOCATIONS_SOURCE } from './contentSources'
import { resolveContactLocations, storeLinkTargets } from './locations'

const legacyLocations = [{ _key: 'k', label: 'Legacy location', address: 'Legacy address' }]

const hours = {
  status: 'confirmed' as const,
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, d === 'sun' ? { state: 'closed' } : { state: 'open', intervals: [{ opens: '09:00', closes: '18:00' }] }])),
}

function store(overrides: Partial<StoreRecord>): StoreRecord {
  return {
    _id: 'id', name: 'Store', slug: 'store', kind: 'boutique', areaLabel: null, address: 'Visible address',
    description: null, image: null, phone: null, directionsUrl: null, visitStatus: 'open', visitingNote: null,
    openingHours: hours, notices: null, websiteVisible: true, ownerConfirmed: true, displayOrder: 10,
    ...overrides,
  }
}

const render = (records: StoreRecord[], today = '2027-02-06') =>
  renderToStaticMarkup(createElement(StoreLocations, { stores: selectPublicStores(records), today }))

test('before cutover the Contact page keeps its embedded locations (current state)', () => {
  assert.equal(LOCATIONS_SOURCE, 'contactPage', 'changing the source is a reviewed cutover: update this test with it')
  const targets = storeLinkTargets({ source: LOCATIONS_SOURCE, availability: { contactPage: true, aboutPage: false }, stores: [] })
  assert.equal(targets.renderedAnchors.size, 0, 'no store anchors, so no store section links yet')
  assert.deepEqual(resolveContactLocations('contactPage', { legacyLocations, stores: [] }), {
    source: 'contactPage',
    locations: legacyLocations,
  })
  assert.deepEqual(resolveContactLocations('contactPage', { legacyLocations: null, stores: [] }), { source: 'contactPage', locations: [] })
})

test('after cutover legacy locations never reappear, even with zero eligible stores', () => {
  const resolved = resolveContactLocations('stores', { legacyLocations, stores: [] })
  assert.deepEqual(resolved, { source: 'stores', stores: [] })
  assert.ok(!JSON.stringify(resolved).includes('Legacy'))
})

test('store links: section links only for rendered stores on a published Contact page, in stores mode', () => {
  const eligible = selectPublicStores([store({ _id: 'a', slug: 'bat-trang' })])
  const hiddenSlug = 'hidden-store' // published but not eligible, so not rendered
  const published = { contactPage: true, aboutPage: false }
  const unpublished = { contactPage: false, aboutPage: true }
  const cases: [string, Parameters<typeof storeLinkTargets>[0], string | null, string | null][] = [
    // [case, input, eligible store link, ineligible store link]
    ['stores mode, Contact published', { source: 'stores', availability: published, stores: eligible }, '/contact#store-bat-trang', '/contact'],
    ['legacy mode, Contact published', { source: 'contactPage', availability: published, stores: eligible }, '/contact', '/contact'],
    ['stores mode, Contact unpublished', { source: 'stores', availability: unpublished, stores: eligible }, null, null],
    ['legacy mode, Contact unpublished', { source: 'contactPage', availability: unpublished, stores: eligible }, null, null],
    ['stores mode, availability unknown', { source: 'stores', availability: null, stores: eligible }, null, null],
    ['stores mode, malformed availability', { source: 'stores', availability: { contactPage: 'yes' } as never, stores: eligible }, null, null],
    ['stores mode, no eligible stores', { source: 'stores', availability: published, stores: [] }, '/contact', '/contact'],
    ['stores mode, malformed store list', { source: 'stores', availability: published, stores: 'x' as never }, '/contact', '/contact'],
  ]
  for (const [name, input, eligibleHref, ineligibleHref] of cases) {
    const targets = storeLinkTargets(input)
    assert.equal(storeHref('bat-trang', targets), eligibleHref, name)
    assert.equal(storeHref(hiddenSlug, targets), ineligibleHref, name)
  }
})

test('every store section link points to an anchor the Contact page renders', () => {
  const records = [
    store({ _id: 'a', slug: 'bat-trang' }),
    store({ _id: 'b', slug: 'ha-noi', visitStatus: 'private' }),
    store({ _id: 'c', slug: 'hidden', websiteVisible: false }),
    store({ _id: 'd', slug: 'unconfirmed', ownerConfirmed: false }),
  ]
  const stores = selectPublicStores(records)
  const html = render(records)
  const anchors = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]))
  const targets = storeLinkTargets({ source: 'stores', availability: { contactPage: true, aboutPage: false }, stores })
  for (const { slug } of records) {
    const href = storeHref(slug, targets)!
    const anchor = href.split('#')[1]
    if (anchor) assert.ok(anchors.has(anchor), `${href} must exist on the page`)
    else assert.equal(href, '/contact', `${slug} has no section, so it links to the page`)
  }
  assert.deepEqual([...targets.renderedAnchors].sort(), [...anchors].sort())
})

test('no eligible stores renders nothing', () => {
  assert.equal(render([]), '')
  assert.equal(render([store({ websiteVisible: false }), store({ ownerConfirmed: false })]), '')
})

test('each store section carries its prefixed anchor, in display order', () => {
  const html = render([store({ _id: 'b', name: 'B', slug: 'b', displayOrder: 20 }), store({ _id: 'a', name: 'A', slug: 'a', displayOrder: 10 })])
  assert.deepEqual([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]), ['store-a', 'store-b'])
})

test('private stores render without address, directions or hours', () => {
  const html = render([store({ visitStatus: 'private', address: 'Secret address', directionsUrl: 'https://maps.example/secret' })])
  assert.ok(!html.includes('Secret address'))
  assert.ok(!html.includes('maps.example'))
  assert.ok(!html.includes('<dl'))
  assert.ok(html.includes('Not open to visitors'))
})

test('hours render only when open with confirmed hours; closed days say Closed', () => {
  const html = render([store({})])
  assert.ok(html.includes('Monday – Saturday'))
  assert.ok(html.includes('9:00 – 18:00'))
  assert.ok(html.includes('<dd>Closed</dd>'))
  assert.ok(!render([store({ visitStatus: 'appointment' })]).includes('<dl'))
  assert.ok(!render([store({ openingHours: { ...hours, status: 'unconfirmed' } })]).includes('<dl'))
})

test('regular hours are labelled as such only when a temporary change applies', () => {
  const plain = render([store({})])
  assert.ok(!plain.includes('data-regular-hours-note'), 'no exception, no extra label')
  assert.ok(plain.includes('aria-label="Regular weekly hours"'))
  const info = render([store({ notices: [{ _key: 'i', kind: 'info', message: 'Ring the bell' }] })])
  assert.ok(!info.includes('data-regular-hours-note'), 'information notices do not change the hours')
})

test('an active changed-hours notice is labelled and takes precedence over the regular hours', () => {
  const notices = [{ _key: 'h', kind: 'changedHours' as const, message: 'Open 9:00 – 12:00', startDate: '2027-02-10', endDate: '2027-02-11' }]
  const during = render([store({ notices })], '2027-02-10')
  assert.ok(during.includes('Changed hours (10 Feb 2027 – 11 Feb 2027): </span>Open 9:00 – 12:00'))
  assert.ok(during.includes('the temporary changes above take precedence on the dates shown'))
  assert.ok(!during.includes('Closed today'), 'changed hours are not a closure')
  assert.ok(during.indexOf('data-notice="changedHours"') < during.indexOf('<dl'), 'the exception comes before the regular hours')
  for (const date of ['2027-02-09', '2027-02-12']) {
    const outside = render([store({ notices })], date)
    assert.ok(!outside.includes('Open 9:00 – 12:00'), date)
    assert.ok(!outside.includes('data-regular-hours-note'), date)
  }
})

test('closure notices override the day and expired notices are hidden', () => {
  const notices = [
    { _key: '1', kind: 'closure' as const, message: 'Closed for Tết', startDate: '2027-02-05', endDate: '2027-02-08' },
    { _key: '2', kind: 'info' as const, message: 'Old notice', startDate: '2027-01-01', endDate: '2027-01-31' },
  ]
  const during = render([store({ notices })], '2027-02-08')
  assert.ok(during.includes('Closed today'))
  assert.ok(during.includes('Temporary closure (5 Feb 2027 – 8 Feb 2027): </span>Closed for Tết'))
  assert.ok(during.includes('the temporary changes above take precedence on the dates shown'))
  assert.ok(during.includes('data-closed-today="true"'))
  assert.ok(!during.includes('Old notice'))
  const after = render([store({ notices })], '2027-02-09')
  assert.ok(!after.includes('Closed today'))
  assert.ok(!after.includes('Closed for Tết'))
  assert.ok(!after.includes('data-regular-hours-note'), 'expired notices no longer qualify the regular hours')
  assert.ok(after.includes('<dl'), 'regular hours still shown')
})
