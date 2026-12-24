// Store eligibility, ordering and link checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WEEKDAYS } from './openingHours'
import { compareStores, isStoreEligible, selectPublicStores, storeHref, toPublicStore, type StoreRecord } from './stores'

const confirmedHours = {
  status: 'confirmed' as const,
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, { state: 'open', intervals: [{ opens: '09:00', closes: '18:00' }] }])),
}

function record(overrides: Partial<StoreRecord> = {}): StoreRecord {
  return {
    _id: 'id-a',
    name: 'Cửa hàng A',
    slug: 'cua-hang-a',
    kind: 'boutique',
    areaLabel: 'Hà Nội',
    address: 'Địa chỉ A',
    description: null,
    image: null,
    phone: null,
    directionsUrl: 'https://maps.example/a',
    visitStatus: 'open',
    visitingNote: null,
    openingHours: confirmedHours,
    notices: null,
    websiteVisible: true,
    ownerConfirmed: true,
    displayOrder: 10,
    ...overrides,
  }
}

test('only visible, owner-confirmed stores with a valid slug, name and kind are eligible', () => {
  assert.equal(isStoreEligible(record()), true)
  for (const overrides of [
    { websiteVisible: false },
    { websiteVisible: null },
    { ownerConfirmed: false },
    { ownerConfirmed: null },
    { slug: null },
    { slug: 'Bad Slug' },
    { slug: 'bát-tràng' },
    { name: '  ' },
    { name: null },
    { kind: 'warehouse' },
    { kind: null },
  ] satisfies Partial<StoreRecord>[]) {
    assert.equal(isStoreEligible(record(overrides)), false, JSON.stringify(overrides))
  }
})

test('order: displayOrder, then name, then _id; missing or invalid order sorts last', () => {
  const stores = [
    record({ _id: 'e', name: 'E', slug: 'e', displayOrder: null }),
    record({ _id: 'd', name: 'D', slug: 'd', displayOrder: Number.NaN }),
    record({ _id: 'c2', name: 'C', slug: 'c-2', displayOrder: 20 }),
    record({ _id: 'c1', name: 'C', slug: 'c-1', displayOrder: 20 }),
    record({ _id: 'b', name: 'B', slug: 'b', displayOrder: 20 }),
    record({ _id: 'a', name: 'Z', slug: 'a', displayOrder: 5 }),
  ]
  assert.deepEqual(selectPublicStores(stores).map((s) => s.id), ['a', 'b', 'c1', 'c2', 'd', 'e'])
  assert.deepEqual([...stores].reverse().sort(compareStores).map((s) => s._id), ['a', 'b', 'c1', 'c2', 'd', 'e'], 'input order does not matter')
})

test('duplicate slugs: only the first store in display order is shown', () => {
  const stores = selectPublicStores([
    record({ _id: 'later', slug: 'same', displayOrder: 20 }),
    record({ _id: 'first', slug: 'same', displayOrder: 10 }),
  ])
  assert.deepEqual(stores.map((s) => s.id), ['first'])
})

test('empty and missing inputs give no stores', () => {
  assert.deepEqual(selectPublicStores([]), [])
  assert.deepEqual(selectPublicStores(null), [])
  assert.deepEqual(selectPublicStores([record({ websiteVisible: false })]), [])
})

test('private locations never expose an address or directions', () => {
  const store = toPublicStore(record({ visitStatus: 'private' }))
  assert.equal(store.address, null)
  assert.equal(store.directionsUrl, null)
  assert.equal(store.schedule, null)
  assert.equal(toPublicStore(record({ visitStatus: 'nonsense' })).visitStatus, 'private', 'unknown status is treated as private')
  assert.equal(toPublicStore(record({ visitStatus: 'nonsense' })).address, null)
})

test('hours are shown only for stores open to visitors with confirmed hours', () => {
  assert.ok(toPublicStore(record()).schedule)
  for (const visitStatus of ['appointment', 'temporarilyClosed', 'private']) {
    assert.equal(toPublicStore(record({ visitStatus })).schedule, null, visitStatus)
  }
  assert.equal(toPublicStore(record({ openingHours: { ...confirmedHours, status: 'unconfirmed' } })).schedule, null)
  assert.equal(toPublicStore(record({ openingHours: null })).schedule, null)
})

test('directions must be https; text fields are trimmed', () => {
  assert.equal(toPublicStore(record({ directionsUrl: 'http://maps.example' })).directionsUrl, null)
  assert.equal(toPublicStore(record({ directionsUrl: 'javascript:alert(1)' })).directionsUrl, null)
  const store = toPublicStore(record({ name: '  A  ', areaLabel: ' ', phone: '' }))
  assert.equal(store.name, 'A')
  assert.equal(store.areaLabel, null)
  assert.equal(store.phone, null)
})

test('store anchors use the store- prefix; links exist only where the anchor is rendered', () => {
  const store = toPublicStore(record({ slug: 'bat-trang' }))
  assert.equal(store.anchorId, 'store-bat-trang')
  assert.equal(storeHref(store, { contactPageRendersStores: true }), '/contact#store-bat-trang')
  assert.equal(storeHref(store, { contactPageRendersStores: false }), null)
  assert.equal(storeHref({ slug: 'Bad Slug' }, { contactPageRendersStores: true }), null)
})
