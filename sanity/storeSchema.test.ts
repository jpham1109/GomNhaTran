// Store schema and Studio validation checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import store, { storeInitialValue } from '../schemas/documents/store'
import openingHours from '../schemas/objects/store/openingHours'
import openingInterval from '../schemas/objects/store/openingInterval'
import { schemaTypes } from '../schemas'
import { CLOSING_TIME_OPTIONS, OPENING_TIME_OPTIONS, WEEKDAYS, publicSchedule } from '../lib/stores/openingHours'
import { isValidDisplayOrder } from '../lib/stores/stores'
import { isValidStoreSlug, normalizeStoreSlug, storeAnchorId } from '../lib/stores/storeIds'
import {
  validateAddress,
  validateDayHours,
  validateDirectionsUrl,
  validateDisplayOrder,
  validateOpeningHoursCompleteness,
  validateOwnerConfirmed,
  validatePhone,
  validateSlug,
} from './storeValidation'

type Field = { name: string; type: string; title?: string; validation?: unknown; options?: { list?: unknown[] } }
const fields = (type: { fields?: unknown[] }) => (type.fields ?? []) as Field[]
const field = (type: { fields?: unknown[] }, name: string) => fields(type).find((f) => f.name === name)!

test('store is registered after the objects it uses', () => {
  const names: string[] = schemaTypes.map((t) => t.name)
  for (const object of ['openingInterval', 'dayHours', 'openingHours', 'storeNotice', 'imageWithAlt']) {
    assert.ok(names.indexOf(object) < names.indexOf('store'), object)
  }
})

test('store has the agreed fields, each with a Vietnamese title', () => {
  assert.deepEqual(fields(store).map((f) => f.name), [
    'name', 'slug', 'kind', 'areaLabel', 'address', 'description', 'image', 'phone', 'directionsUrl',
    'visitStatus', 'visitingNote', 'openingHours', 'notices',
    'websiteVisible', 'ownerConfirmed', 'displayOrder',
  ])
  for (const f of fields(store)) assert.ok(f.title && /[ạ-ỹà-ýđĐ]|Ảnh/.test(f.title), `${f.name}: ${f.title}`)
  assert.deepEqual((field(store, 'kind').options!.list as { value: string }[]).map((o) => o.value), ['boutique', 'studio'])
  assert.deepEqual(
    (field(store, 'visitStatus').options!.list as { value: string }[]).map((o) => o.value),
    ['open', 'appointment', 'temporarilyClosed', 'private'],
  )
})

test('opening hours have a status and all seven days; times come from fixed lists', () => {
  assert.deepEqual(fields(openingHours).map((f) => f.name), ['status', ...WEEKDAYS])
  assert.deepEqual(field(openingInterval, 'opens').options!.list, OPENING_TIME_OPTIONS)
  assert.deepEqual(field(openingInterval, 'closes').options!.list, CLOSING_TIME_OPTIONS)
})

test('new stores start hidden, unconfirmed, not open to visitors, with unconfirmed hours', async () => {
  const fetchReturning = (value: unknown) => ({ getClient: () => ({ fetch: async () => value }) })
  const first = await storeInitialValue({}, fetchReturning(null))
  assert.deepEqual(first, {
    kind: 'boutique',
    websiteVisible: false,
    ownerConfirmed: false,
    visitStatus: 'private',
    displayOrder: 10,
    openingHours: { status: 'unconfirmed' },
  })
  assert.equal((await storeInitialValue({}, fetchReturning(30))).displayOrder, 40, 'placed after existing stores')
  assert.equal((await storeInitialValue({}, fetchReturning(12.5))).displayOrder, 22)
})

test('publishing requires owner confirmation (blocking error)', () => {
  assert.equal(validateOwnerConfirmed(true), true)
  for (const value of [false, undefined, null, 'true']) assert.equal(typeof validateOwnerConfirmed(value), 'string')
})

test('private locations must not publish an address or directions; others need an address', () => {
  assert.equal(typeof validateAddress('12 Đường X', { visitStatus: 'private' }), 'string')
  assert.equal(validateAddress('', { visitStatus: 'private' }), true)
  assert.equal(validateAddress(undefined, { visitStatus: 'private' }), true)
  for (const visitStatus of ['open', 'appointment', 'temporarilyClosed'] as const) {
    assert.equal(validateAddress('12 Đường X', { visitStatus }), true)
    assert.equal(typeof validateAddress('  ', { visitStatus }), 'string')
  }
  assert.equal(typeof validateDirectionsUrl('https://maps.example', { visitStatus: 'private' }), 'string')
  assert.equal(validateDirectionsUrl('https://maps.example', { visitStatus: 'open' }), true)
  assert.equal(typeof validateDirectionsUrl('http://maps.example', { visitStatus: 'open' }), 'string')
  assert.equal(validateDirectionsUrl(undefined, { visitStatus: 'private' }), true)
})

test('confirmed hours must determine all seven days before publishing', () => {
  const allClosed = Object.fromEntries(WEEKDAYS.map((d) => [d, { state: 'closed' }]))
  assert.equal(validateOpeningHoursCompleteness({ status: 'confirmed', ...allClosed }), true)
  assert.match(String(validateOpeningHoursCompleteness({ status: 'confirmed', ...allClosed, sun: {} })), /Chủ Nhật/)
  assert.equal(validateOpeningHoursCompleteness({ status: 'unconfirmed' }), true)
  assert.equal(validateOpeningHoursCompleteness(undefined), true)
})

test('phone, display order and slug validation', () => {
  assert.equal(validatePhone('+84 904 661 988'), true)
  assert.equal(validatePhone(undefined), true)
  assert.equal(typeof validatePhone('call us'), 'string')
  assert.equal(validateDisplayOrder(0), true)
  assert.equal(validateDisplayOrder(20), true)
  for (const bad of [undefined, -1, 1.5, '10']) assert.equal(typeof validateDisplayOrder(bad), 'string')
  assert.equal(validateSlug({ current: 'bat-trang' }), true)
  for (const bad of [undefined, {}, { current: 'Bat-Trang' }, { current: 'bát-tràng' }, { current: '-x' }, { current: 'a--b' }, { current: 'x'.repeat(65) }]) {
    assert.equal(typeof validateSlug(bad as { current?: string }), 'string', JSON.stringify(bad))
  }
})

test('slugs normalize Vietnamese text to ASCII', () => {
  assert.equal(normalizeStoreSlug('Gốm Nhà Trần – Bát Tràng'), 'gom-nha-tran-bat-trang')
  assert.equal(normalizeStoreSlug('Đường Đê La Thành'), 'duong-de-la-thanh')
  assert.equal(normalizeStoreSlug('  Phố Hàng Bông, số 12!  '), 'pho-hang-bong-so-12')
  assert.equal(normalizeStoreSlug('Ấm Ức Ở Ưu'), 'am-uc-o-uu')
  assert.equal(normalizeStoreSlug(''), '')
  assert.equal(normalizeStoreSlug(null), '')
  assert.ok(normalizeStoreSlug('a '.repeat(80)).length <= 64)
  assert.ok(!normalizeStoreSlug('a '.repeat(80)).endsWith('-'))
  assert.ok(isValidStoreSlug(normalizeStoreSlug('Xưởng gốm Bát Tràng')))
})

test('store anchors are prefixed', () => {
  assert.equal(storeAnchorId('bat-trang'), 'store-bat-trang')
})

test('Studio and site apply the same display-order and opening-hours rules', () => {
  for (const value of [0, 20, 2147483647, -1, 1.5, Number.NaN, '10', null, undefined, 2 ** 60]) {
    assert.equal(validateDisplayOrder(value) === true, isValidDisplayOrder(value), String(value))
  }
  const week = Object.fromEntries(WEEKDAYS.map((d) => [d, { state: 'closed' }]))
  // An unknown state is not "determined" for the Studio either, and the site fails closed.
  const misspelt = { status: 'confirmed' as const, ...week, sun: { state: 'opne' } }
  assert.match(String(validateOpeningHoursCompleteness(misspelt as never)), /Chủ Nhật/)
  assert.notEqual(validateDayHours(misspelt.sun as never), true)
  assert.equal(publicSchedule(misspelt), null)
  assert.equal(typeof validateOpeningHoursCompleteness({ status: 'yes' } as never), 'string', 'unknown status is an error')
})
