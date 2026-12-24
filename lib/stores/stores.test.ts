// Store eligibility, ordering and link checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WEEKDAYS } from './openingHours'
import {
  compareStores,
  isStoreEligible,
  isValidDisplayOrder,
  selectPublicStores,
  storeHref,
  toPublicStore,
  type StoreLinkTargets,
  type StoreRecord,
} from './stores'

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

test('displayOrder is valid only as a nonnegative integer (the Studio rule)', () => {
  for (const ok of [0, 1, 10, 2147483647, Number.MAX_SAFE_INTEGER]) assert.equal(isValidDisplayOrder(ok), true, String(ok))
  for (const bad of [undefined, null, -1, -0.5, 1.5, Number.NaN, Infinity, -Infinity, 2 ** 60, '10', true, [], {}]) {
    assert.equal(isValidDisplayOrder(bad), false, String(bad))
  }
})

test('invalid display orders sort after every valid one, with no sentinel collision', () => {
  const stores = [
    record({ _id: 'missing', name: 'A', slug: 'missing', displayOrder: null }),
    record({ _id: 'negative', name: 'B', slug: 'negative', displayOrder: -5 }),
    record({ _id: 'fraction', name: 'C', slug: 'fraction', displayOrder: 0.5 }),
    record({ _id: 'text', name: 'D', slug: 'text', displayOrder: '1' as never }),
    record({ _id: 'infinite', name: 'E', slug: 'infinite', displayOrder: Infinity }),
    record({ _id: 'max', name: 'Z', slug: 'max', displayOrder: 2147483647 }),
    record({ _id: 'zero', name: 'Y', slug: 'zero', displayOrder: 0 }),
  ]
  assert.deepEqual(
    selectPublicStores(stores).map((s) => s.id),
    // Valid by value (the former sentinel value is an ordinary valid value),
    // then invalid ones by name, never by their invalid value.
    ['zero', 'max', 'missing', 'negative', 'fraction', 'text', 'infinite'],
  )
})

test('ties are broken by name, then _id; the order does not depend on input order', () => {
  const stores = [
    record({ _id: 'b2', name: 'B', slug: 'b-2', displayOrder: 10 }),
    record({ _id: 'b1', name: 'B', slug: 'b-1', displayOrder: 10 }),
    record({ _id: 'a', name: 'A', slug: 'a', displayOrder: 10 }),
    record({ _id: 'x2', name: 'X', slug: 'x-2', displayOrder: -1 }),
    record({ _id: 'x1', name: 'X', slug: 'x-1', displayOrder: 1.5 }),
    record({ _id: 'first', name: 'Z', slug: 'first', displayOrder: 1 }),
  ]
  const expected = ['first', 'a', 'b1', 'b2', 'x1', 'x2']
  // Every rotation and its reverse.
  for (let i = 0; i < stores.length; i++) {
    const rotated = [...stores.slice(i), ...stores.slice(0, i)]
    assert.deepEqual(selectPublicStores(rotated).map((s) => s.id), expected)
    assert.deepEqual(selectPublicStores(rotated.reverse()).map((s) => s.id), expected)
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

test('store anchors use the store- prefix; links point only to rendered anchors on an available page', () => {
  const store = toPublicStore(record({ slug: 'bat-trang' }))
  assert.equal(store.anchorId, 'store-bat-trang')
  const rendered: StoreLinkTargets = { contactHref: '/contact', renderedAnchors: new Set(['store-bat-trang']) }
  assert.equal(storeHref('bat-trang', rendered), '/contact#store-bat-trang')
  assert.equal(storeHref('other', rendered), '/contact', 'a store without a rendered section falls back to /contact')
  for (const bad of ['Bad Slug', '', null, undefined, 42, 'store-bat-trang']) {
    assert.equal(storeHref(bad, rendered), '/contact', `slug ${JSON.stringify(bad)}`)
  }
  assert.equal(storeHref('bat-trang', { contactHref: null, renderedAnchors: new Set(['store-bat-trang']) }), null, 'never link to an unavailable page')
})

test('malformed records never throw: non-string text is absent, non-array notices are empty', () => {
  const junk = { name: 42, areaLabel: {}, address: ['x'], phone: 123, visitingNote: true, directionsUrl: 7, notices: { 0: 'x' } }
  assert.doesNotThrow(() => selectPublicStores([record(junk as never)]))
  assert.deepEqual(selectPublicStores([record(junk as never)]), [], 'a store without a text name is not eligible')
  const store = toPublicStore(record({ ...junk, name: 'A' } as never))
  assert.deepEqual([store.areaLabel, store.address, store.phone, store.visitingNote, store.directionsUrl], [null, null, null, null, null])
  assert.deepEqual(store.notices, [])
  assert.equal(toPublicStore(record({ openingHours: 'confirmed' as never })).schedule, null)
})
