// Contact locations source transition and store rendering checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import StoreLocations from '../../components/sections/StoreLocations'
import { WEEKDAYS } from '../stores/openingHours'
import { selectPublicStores, type StoreRecord } from '../stores/stores'
import { LOCATIONS_SOURCE } from './contentSources'
import { contactPageRendersStores, resolveContactLocations } from './locations'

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
  assert.equal(contactPageRendersStores(LOCATIONS_SOURCE), false, 'no store anchors, so no store links yet')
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
  assert.equal(contactPageRendersStores('stores'), true)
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

test('closure notices override the day and expired notices are hidden', () => {
  const notices = [
    { _key: '1', kind: 'closure' as const, message: 'Closed for Tết', startDate: '2027-02-05', endDate: '2027-02-08' },
    { _key: '2', kind: 'info' as const, message: 'Old notice', startDate: '2027-01-01', endDate: '2027-01-31' },
  ]
  const during = render([store({ notices })], '2027-02-08')
  assert.ok(during.includes('Closed today'))
  assert.ok(during.includes('Closed for Tết'))
  assert.ok(!during.includes('Old notice'))
  const after = render([store({ notices })], '2027-02-09')
  assert.ok(!after.includes('Closed today'))
  assert.ok(!after.includes('Closed for Tết'))
})
