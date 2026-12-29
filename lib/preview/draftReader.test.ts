// Draft preview reads: the site's own queries and store policy, evaluated with
// groq-js against a model of the `drafts` perspective, plus source checks on
// the draft client. Run with: npm test
//
// The overlay below models the documented `drafts` perspective: a draft
// replaces its published document, and draft-only documents appear under
// their published IDs. Real draft reads are verified against the Content
// Lake with an approved token before merge (docs/project/hosting.md).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { evaluate, parse } from 'groq-js'
import { readHomepage } from '../home/homepageSource'
import { resolveHomepage } from '../home/homepage'
import { WEEKDAYS, vietnamDate } from '../stores/openingHours'
import type { DraftFetch } from './draftReader'

process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??= 'test'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { draftHomepageReader }: typeof import('./draftReader') = require('./draftReader')

type Doc = { _id: string; _type: string; [key: string]: unknown }

/** The `drafts` perspective: drafts win, under their published IDs. */
function draftsPerspective(raw: Doc[]): Doc[] {
  const byId = new Map<string, Doc>()
  for (const doc of raw) if (!doc._id.startsWith('drafts.')) byId.set(doc._id, doc)
  for (const doc of raw) {
    if (!doc._id.startsWith('drafts.')) continue
    const id = doc._id.slice('drafts.'.length)
    byId.set(id, { ...doc, _id: id, _originalId: doc._id })
  }
  return [...byId.values()]
}

/** The `published` perspective, for comparison: drafts never appear. */
const publishedPerspective = (raw: Doc[]) => raw.filter((doc) => !doc._id.startsWith('drafts.'))

function recorder(dataset: Doc[]) {
  const calls: string[] = []
  const fetch: DraftFetch = async <T,>(query: string, tag: string) => {
    calls.push(tag)
    return (await (await evaluate(parse(query), { dataset })).get()) as T
  }
  return { fetch, calls }
}

const hours = {
  status: 'confirmed',
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, { state: 'open', intervals: [{ opens: '08:00', closes: '18:00' }] }])),
}

const store = (id: string, overrides: Record<string, unknown> = {}): Doc => ({
  _id: id,
  _type: 'store',
  name: `Cửa hàng ${id}`,
  slug: { _type: 'slug', current: id.replace(/^drafts\./, '') },
  kind: 'boutique',
  areaLabel: 'Khu ví dụ',
  address: '1 Phố Ví Dụ',
  visitStatus: 'open',
  openingHours: hours,
  websiteVisible: true,
  ownerConfirmed: true,
  displayOrder: 10,
  ...overrides,
})

const homePage = (id: string, headline: string): Doc => ({
  _id: id,
  _type: 'homePage',
  hero: {
    _type: 'hero',
    headline,
    subheadline: 'Từ xưởng gia đình',
    image: { _type: 'imageWithAlt', asset: { _type: 'image', asset: { _type: 'reference', _ref: 'image-hero' } }, alt: 'Bình gốm' },
  },
  storesSection: { _type: 'homeStoresSection', title: 'Cửa hàng' },
})

const heroAsset: Doc = { _id: 'image-hero', _type: 'sanity.imageAsset', url: 'https://cdn.sanity.io/images/p/d/image-hero.jpg' }

const today = vietnamDate(new Date('2027-01-10T03:00:00Z'))
const availability = { contactPage: true, aboutPage: false }
const view = (page: Parameters<typeof resolveHomepage>[0], stores: Parameters<typeof resolveHomepage>[1]['stores']) =>
  resolveHomepage(page, { availability, stores, locationsSource: 'contactPage', today })

test('a canonical draft-only Homepage renders in preview and stays invisible to published reads', async () => {
  const raw = [heroAsset, homePage('drafts.homePage', 'Bản nháp đầu tiên'), store('a')]
  const draft = await readHomepage('homePage', draftHomepageReader(recorder(draftsPerspective(raw)).fetch))
  assert.equal(draft.page?.hero?.headline, 'Bản nháp đầu tiên')
  const rendered = view(draft.page, draft.stores)
  assert.equal(rendered.mode, 'cms')

  const published = await readHomepage('homePage', draftHomepageReader(recorder(publishedPerspective(raw)).fetch))
  assert.equal(published.page, null)
  assert.deepEqual(view(published.page, published.stores), { mode: 'fallback' })
})

test('only the canonical Homepage ID is read: a stray draft of another ID is ignored', async () => {
  const raw = [homePage('drafts.homePage-copy', 'Bản sao'), homePage('homePage', 'Đã xuất bản')]
  const { page } = await readHomepage('homePage', draftHomepageReader(recorder(draftsPerspective(raw)).fetch))
  assert.equal(page?.hero?.headline, 'Đã xuất bản')
})

test('unpublished edits override the published Homepage and published Stores', async () => {
  const raw = [
    homePage('homePage', 'Đã xuất bản'),
    homePage('drafts.homePage', 'Đang sửa'),
    store('a', { name: 'Tên cũ' }),
    store('drafts.a', { name: 'Tên mới', areaLabel: 'Khu mới' }),
  ]
  const { page, stores } = await readHomepage('homePage', draftHomepageReader(recorder(draftsPerspective(raw)).fetch))
  assert.equal(page?.hero?.headline, 'Đang sửa')
  assert.deepEqual(stores.map((s) => [s.slug, s.name, s.areaLabel]), [['a', 'Tên mới', 'Khu mới']])
})

test('draft Stores obey the published eligibility, privacy and order rules', async () => {
  const raw = [
    homePage('homePage', 'Trang chủ'),
    // A visible store whose draft hides it, and one whose draft un-confirms it.
    store('hidden'),
    store('drafts.hidden', { websiteVisible: false }),
    store('unconfirmed'),
    store('drafts.unconfirmed', { ownerConfirmed: false }),
    // Draft-only stores: eligible, not confirmed, without a slug.
    store('drafts.new', { displayOrder: 1 }),
    store('drafts.pending', { ownerConfirmed: null }),
    store('drafts.noslug', { slug: null }),
    // A draft that makes a store private: never an address.
    store('studio', { kind: 'studio' }),
    store('drafts.studio', { kind: 'studio', visitStatus: 'private' }),
  ]
  const { stores } = await readHomepage('homePage', draftHomepageReader(recorder(draftsPerspective(raw)).fetch))
  assert.deepEqual(stores.map((s) => s.slug), ['new', 'studio'])
  const studio = stores.find((s) => s.slug === 'studio')!
  assert.equal(studio.visitStatus, 'private')
  assert.equal(studio.address, null)
  assert.equal(studio.schedule, null, 'no hours for private locations')
})

test('a draft that duplicates a published slug yields one row, chosen by the shared order', async () => {
  const raw = [
    heroAsset,
    homePage('homePage', 'Trang chủ'),
    store('first', { slug: { _type: 'slug', current: 'shared' }, displayOrder: 5, name: 'Đầu tiên' }),
    store('drafts.second', { slug: { _type: 'slug', current: 'shared' }, displayOrder: 1, name: 'Bản nháp' }),
  ]
  const { page, stores } = await readHomepage('homePage', draftHomepageReader(recorder(draftsPerspective(raw)).fetch))
  assert.deepEqual(stores.map((s) => [s.slug, s.name]), [['shared', 'Bản nháp']])
  const rendered = view(page, stores)
  assert.equal(rendered.mode, 'cms')
  if (rendered.mode === 'cms') assert.equal(rendered.stores?.groups.flatMap((g) => g.stores).length, 1)
})

test("HOMEPAGE_SOURCE = 'fallback' disables draft rendering: nothing is read", async () => {
  const { fetch, calls } = recorder(draftsPerspective([homePage('drafts.homePage', 'Bản nháp'), store('a')]))
  const result = await readHomepage('fallback', draftHomepageReader(fetch))
  assert.deepEqual(result, { page: null, stores: [] })
  assert.deepEqual(calls, [])
  assert.deepEqual(view(result.page, result.stores), { mode: 'fallback' })
})

test('without a Homepage, stores are not read in preview either', async () => {
  const { fetch, calls } = recorder(draftsPerspective([store('drafts.a')]))
  assert.deepEqual(await readHomepage('homePage', draftHomepageReader(fetch)), { page: null, stores: [] })
  assert.deepEqual(calls, ['preview.homePage'])
})

test('a failed draft read is an error, never an empty or published result', async () => {
  const failing: DraftFetch = async () => {
    throw new Error('Unauthorized')
  }
  await assert.rejects(readHomepage('homePage', draftHomepageReader(failing)), /Unauthorized/)
})

const read = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8')

test('the draft client is server-only, authenticated, uncached and separate from the public client', () => {
  const draft = read('lib/sanity/draftClient.ts')
  assert.match(draft, /^import 'server-only'\n/, 'first statement')
  assert.match(draft, /perspective: 'drafts'/)
  assert.match(draft, /useCdn: false/)
  assert.match(draft, /stega: false/)
  assert.equal((draft.match(/\{ cache: 'no-store'/g) ?? []).length, 2, 'every fetch')
  assert.doesNotMatch(draft, /next:|revalidate|tags:/, 'no persistent cache options')
  assert.doesNotMatch(draft, /console\./, 'nothing logged')

  const pub = read('lib/sanity/client.ts')
  assert.match(pub, /perspective: 'published'/)
  assert.doesNotMatch(pub, /token\s*:|SANITY_API_READ_TOKEN/)
})

test('the read token is referenced only by the preview configuration', () => {
  const root = join(__dirname, '../..')
  const files: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (['node_modules', '.next', '.git', 'v0-import', 'backups', 'review-screenshots'].includes(name)) continue
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (/\.(t|j)sx?$|\.mjs$/.test(name) && !/\.test\./.test(name) && readFileSync(path, 'utf8').includes('SANITY_API_READ_TOKEN')) {
        files.push(relative(root, path))
      }
    }
  }
  walk(root)
  assert.deepEqual(files, ['lib/preview/config.ts'])
  assert.doesNotMatch(read('lib/preview/config.ts'), /NEXT_PUBLIC_SANITY_API|NEXT_PUBLIC_[A-Z_]*TOKEN/)
})
