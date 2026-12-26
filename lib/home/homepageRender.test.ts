// Homepage store rows rendered to markup, and link-safety source checks.
// (Sections with images are checked in the browser and the built HTML:
// next/image and SVG imports need the Next.js build.) Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import HomeStoreList from '../../components/sections/HomeStoreList'
import { WEEKDAYS } from '../stores/openingHours'
import { selectPublicStores, type StoreRecord } from '../stores/stores'
import type { PageAvailability } from '../sanity/types'
import { resolveHomepage, type HomepageContext } from './homepage'

const hours = {
  status: 'confirmed' as const,
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, d === 'sun' ? { state: 'closed' } : { state: 'open', intervals: [{ opens: '08:00', closes: '18:00' }] }])),
}

function storeRecord(overrides: Partial<StoreRecord>): StoreRecord {
  return {
    _id: 'id', name: 'Store', slug: 'store', kind: 'boutique', areaLabel: 'Area', address: 'Address',
    description: null, image: null, phone: null, directionsUrl: null, visitStatus: 'open', visitingNote: null,
    openingHours: hours, notices: null, websiteVisible: true, ownerConfirmed: true, displayOrder: 10,
    ...overrides,
  }
}

const page = {
  hero: { eyebrow: null, headline: 'Gốm', subheadline: null, image: { url: 'https://cdn.sanity.io/images/p/d/h.jpg', alt: 'Ảnh', caption: null }, cta: null },
  aboutTeaser: null,
  craftProcess: null,
  brandStatement: null,
  storesSection: { eyebrow: null, title: 'Cửa hàng', intro: null, image: null },
  seo: null,
}

function render(records: StoreRecord[], overrides: Partial<HomepageContext> = {}) {
  const view = resolveHomepage(page, {
    availability: { contactPage: true, aboutPage: false },
    stores: selectPublicStores(records),
    locationsSource: 'contactPage',
    today: '2027-02-06',
    ...overrides,
  })
  assert.equal(view.mode, 'cms')
  if (view.mode !== 'cms' || !view.stores) return ''
  return renderToStaticMarkup(createElement(HomeStoreList, { groups: view.stores.groups }))
}

const RECORDS = [
  storeRecord({ _id: 'a', slug: 'a', name: 'Cửa hàng A' }),
  storeRecord({ _id: 'p', slug: 'p', name: 'Xưởng P', kind: 'studio', visitStatus: 'private', address: 'Không hiển thị', directionsUrl: 'https://example.com/x' }),
]

test('store rows link only through storeHref: /contact before the locations cutover', () => {
  const html = render(RECORDS)
  assert.deepEqual([...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]), ['/contact', '/contact'])
})

test('store rows link to their Contact sections after the locations cutover', () => {
  const html = render(RECORDS, { locationsSource: 'stores' })
  assert.deepEqual([...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]), ['/contact#store-a', '/contact#store-p'])
})

test('a linked row is one focus target named by the visible store name only', () => {
  const html = render([
    storeRecord({
      _id: 'store.with dots', slug: 'n', name: 'Cửa hàng N',
      notices: [{ _key: 'c', kind: 'changedHours', message: 'Chỉ mở buổi sáng.', startDate: '2027-02-05', endDate: '2027-02-07' }],
    }),
  ])
  const links = [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0])
  assert.equal(links.length, 1, 'one link per row')
  const labelledBy = links[0].match(/aria-labelledby="([^"]+)"/)?.[1]
  assert.equal(labelledBy, 'home-store-n', 'the store anchor ID (store-<slug>) with a home- prefix')
  const named = html.match(new RegExp(`<p id="${labelledBy}"[^>]*>([^<]*)</p>`))?.[1]
  assert.equal(named, 'Cửa hàng N', 'the name is exactly the visible store name, not the schedule or notices')
  assert.equal((html.match(/ id="/g) ?? []).length, 1)
  assert.doesNotMatch(links[0], /aria-label=/)
  assert.match(html, /Chỉ mở buổi sáng\./, 'the notice is still shown in the row')
})

test('Sanity IDs that differ only in punctuation never share a label ID', () => {
  // The earlier scheme mapped every non [A-Za-z0-9_-] character of the _id to
  // "-", so these three IDs all became "home-store-store-a".
  const html = render([
    storeRecord({ _id: 'store.a', slug: 'cua-hang-mot', name: 'Cửa hàng Một', displayOrder: 1 }),
    storeRecord({ _id: 'store-a', slug: 'cua-hang-hai', name: 'Cửa hàng Hai', displayOrder: 2 }),
    storeRecord({ _id: 'store a', slug: 'xuong-ba', name: 'Xưởng Ba', kind: 'studio', displayOrder: 3 }),
  ])
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
  assert.deepEqual(ids, ['home-store-cua-hang-mot', 'home-store-cua-hang-hai', 'home-store-xuong-ba'])
  assert.equal(new Set(ids).size, ids.length, 'every element ID is unique')
  const references = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map((m) => m[1])
  assert.deepEqual(references, ids, 'each link references its own row name')
  for (const [id, name] of [['home-store-cua-hang-mot', 'Cửa hàng Một'], ['home-store-cua-hang-hai', 'Cửa hàng Hai'], ['home-store-xuong-ba', 'Xưởng Ba']]) {
    assert.equal(html.match(new RegExp(`<p id="${id}"[^>]*>([^<]*)</p>`))?.[1], name)
  }
  assert.ok(ids.every((id) => !/^store-/.test(id)), 'never equal to a Contact page section ID')
})

test('two documents with the same slug render one row, so one label ID', () => {
  const html = render([
    storeRecord({ _id: 'store.dup', slug: 'trung', name: 'Cửa hàng A', displayOrder: 1 }),
    storeRecord({ _id: 'store-dup', slug: 'trung', name: 'Cửa hàng B', displayOrder: 2 }),
  ])
  assert.deepEqual([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), ['home-store-trung'])
  assert.match(html, />Cửa hàng A</)
  assert.doesNotMatch(html, />Cửa hàng B</, 'the first store in display order wins, as on Contact')
})

test('unlinked rows carry no aria-labelledby', () => {
  assert.doesNotMatch(render(RECORDS, { availability: { contactPage: false, aboutPage: false } }), /aria-labelledby/)
})

test('with the Contact page unavailable, store rows are plain text', () => {
  const unavailable: PageAvailability = { contactPage: false, aboutPage: false }
  const html = render(RECORDS, { availability: unavailable })
  assert.doesNotMatch(html, /<a\b|href=/)
  assert.match(html, /Cửa hàng A/)
  assert.doesNotMatch(html, /→/, 'no arrow without a link')
})

test('private locations show their area and status, never their address or directions', () => {
  const html = render(RECORDS)
  assert.match(html, /Not open to visitors/)
  assert.doesNotMatch(html, /Không hiển thị|example\.com/)
})

test('exceptions precede the regular hours, which are then labelled', () => {
  const html = render([
    storeRecord({ notices: [{ _key: 'x', kind: 'closure', message: 'Nghỉ Tết.', startDate: '2027-02-06', endDate: '2027-02-08' }] }),
  ])
  const order = ['Closed today', 'Temporary closure (6 Feb 2027 – 8 Feb 2027): ', 'Nghỉ Tết.', 'Regular hours', 'Mon – Sat 8:00 – 18:00', 'Sun Closed']
  const text = html.replace(/<[^>]+>/g, '')
  const positions = order.map((part) => text.indexOf(part))
  assert.ok(positions.every((p) => p >= 0), JSON.stringify(positions))
  assert.deepEqual([...positions].sort((a, b) => a - b), positions)

  const plain = render([storeRecord({})])
  assert.doesNotMatch(plain, /Regular hours|Closed today/)
  assert.match(plain.replace(/<[^>]+>/g, ''), /Mon – Sat 8:00 – 18:00/)
  assert.match(plain, /<span class="whitespace-nowrap">8:00 – 18:00<\/span>/, 'a time range never breaks across lines')
})

test('rows leave out every empty element', () => {
  const html = render([storeRecord({ address: '  ', areaLabel: null, openingHours: null })])
  assert.doesNotMatch(html, /<(p|span|h3|li|div)[^>]*>\s*<\/\1>/)
})

test('Homepage code never builds store or Contact links by hand, and reads stores only via getStores()', () => {
  const root = join(__dirname, '../..')
  const files = [
    'lib/home/homepage.ts',
    'app/(site)/page.tsx',
    ...readdirSync(join(root, 'components/sections')).filter((f) => f.startsWith('Home')).map((f) => `components/sections/${f}`),
  ]
  for (const file of files) {
    // Code only: comments may describe the links.
    const source = readFileSync(join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    assert.doesNotMatch(source, /#store-|storeAnchorId|`\/contact|'\/contact#/, `${file}: store links come from storeHref()`)
    assert.doesNotMatch(source, /STORES_QUERY|_type\s*==\s*["']store["']/, `${file}: stores come from getStores()`)
  }
})
