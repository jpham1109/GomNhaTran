// Homepage view model: rendering eligibility, normalization, CTAs, stores and
// metadata. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WEEKDAYS } from '../stores/openingHours'
import { selectPublicStores, type StoreRecord } from '../stores/stores'
import type { PageAvailability, SanityCta, SanityHomePage, SanityImageSlot } from '../sanity/types'
import {
  FALLBACK_INTRO,
  homepageMetadataInput,
  resolveHomepage,
  stripQuoteMarks,
  type HomepageContext,
  type HomepageView,
} from './homepage'

const img = (name: string, overrides: Partial<SanityImageSlot> = {}): SanityImageSlot => ({
  url: `https://cdn.sanity.io/images/p/d/${name}.jpg`,
  alt: `${name} alt`,
  caption: null,
  ...overrides,
})

const contactCta: SanityCta = {
  label: 'Visit our stores',
  link: { linkType: 'internal', internalLink: { _type: 'contactPage', slug: null }, page: null, href: null },
}

const hero = (overrides: Partial<NonNullable<SanityHomePage['hero']>> = {}): SanityHomePage['hero'] => ({
  eyebrow: 'Bát Tràng',
  headline: 'Gốm làm bằng tay',
  subheadline: 'Từ xưởng gia đình',
  image: img('hero'),
  cta: null,
  ...overrides,
})

const heroOnly = (overrides: Partial<SanityHomePage> = {}): SanityHomePage => ({
  hero: hero(),
  aboutTeaser: null,
  craftProcess: null,
  brandStatement: null,
  storesSection: null,
  seo: null,
  ...overrides,
})

const fullPage = (): SanityHomePage => ({
  hero: hero({ cta: contactCta }),
  aboutTeaser: { eyebrow: 'Câu chuyện', headline: 'Ba thế hệ', body: 'Đoạn một.\n\nĐoạn hai.', image: img('story'), detailImage: img('detail') },
  craftProcess: {
    eyebrow: null,
    title: 'Quy trình',
    intro: 'Giới thiệu',
    stages: [
      { _key: 's1', title: 'Nhào đất', body: 'Mô tả', image: img('s1') },
      { _key: 's2', title: 'Vuốt gốm', body: null, image: null },
    ],
  },
  brandStatement: { quote: 'Gốm là ký ức.', attribution: 'Nhà Trần' },
  storesSection: { eyebrow: null, title: 'Cửa hàng', intro: null, image: null },
  seo: null,
})

const hours = {
  status: 'confirmed' as const,
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, { state: 'open', intervals: [{ opens: '08:00', closes: '18:00' }] }])),
}

function storeRecord(overrides: Partial<StoreRecord>): StoreRecord {
  return {
    _id: 'id', name: 'Store', slug: 'store', kind: 'boutique', areaLabel: 'Area', address: 'Address',
    description: null, image: null, phone: null, directionsUrl: null, visitStatus: 'open', visitingNote: null,
    openingHours: hours, notices: null, websiteVisible: true, ownerConfirmed: true, displayOrder: 10,
    ...overrides,
  }
}

const STORES = selectPublicStores([
  storeRecord({ _id: 'a', name: 'Boutique A', slug: 'a', displayOrder: 1 }),
  storeRecord({ _id: 's', name: 'Studio S', slug: 's', kind: 'studio', visitStatus: 'private', displayOrder: 2 }),
  storeRecord({ _id: 'b', name: 'Boutique B', slug: 'b', displayOrder: 3 }),
  // Never shown: filtered by the shared eligibility rules.
  storeRecord({ _id: 'h', name: 'Hidden', slug: 'h', websiteVisible: false, displayOrder: 0 }),
  storeRecord({ _id: 'u', name: 'Unconfirmed', slug: 'u', ownerConfirmed: false, displayOrder: 0 }),
])

const PUBLISHED: PageAvailability = { contactPage: true, aboutPage: false }
const UNPUBLISHED: PageAvailability = { contactPage: false, aboutPage: false }

const context = (overrides: Partial<HomepageContext> = {}): HomepageContext => ({
  availability: PUBLISHED,
  stores: STORES,
  locationsSource: 'contactPage',
  today: '2027-02-06',
  ...overrides,
})

function cms(view: HomepageView) {
  assert.equal(view.mode, 'cms')
  return view as Extract<HomepageView, { mode: 'cms' }>
}

// ── Fallback ───────────────────────────────────────────────────────────────

test('no document, or a hero that is not complete, renders the fallback', () => {
  assert.deepEqual(resolveHomepage(null, context()), { mode: 'fallback' })
  assert.deepEqual(resolveHomepage(undefined, context()), { mode: 'fallback' })
  for (const bad of [
    null,
    hero({ headline: '   ' }),
    hero({ image: null }),
    hero({ image: img('hero', { url: null }) }),
    hero({ headline: 'x'.repeat(61) }),
    hero({ image: img('hero', { alt: ' ' }) }),
    hero({ subheadline: 'x'.repeat(121) }),
  ]) {
    assert.deepEqual(resolveHomepage(heroOnly({ hero: bad }), context()), { mode: 'fallback' }, JSON.stringify(bad))
  }
})

test('the fallback ignores every other section of an unrendered document', () => {
  const page = { ...fullPage(), hero: hero({ image: null }) }
  assert.deepEqual(resolveHomepage(page, context()), { mode: 'fallback' })
})

// ── Hero and optional sections ─────────────────────────────────────────────

test('a complete hero alone renders a hero-only page', () => {
  const view = cms(resolveHomepage(heroOnly(), context()))
  assert.deepEqual(view.hero, {
    eyebrow: 'Bát Tràng',
    headline: 'Gốm làm bằng tay',
    subheadline: 'Từ xưởng gia đình',
    image: { url: 'https://cdn.sanity.io/images/p/d/hero.jpg', alt: 'hero alt', caption: null },
    cta: null,
  })
  assert.equal(view.story, null)
  assert.equal(view.craft, null)
  assert.equal(view.statement, null)
  assert.equal(view.stores, null, 'stores need a complete section, not just eligible stores')
})

test('a complete page renders every section', () => {
  const view = cms(resolveHomepage(fullPage(), context()))
  assert.deepEqual(view.story?.paragraphs, ['Đoạn một.', 'Đoạn hai.'])
  assert.equal(view.story?.detailImage?.alt, 'detail alt')
  assert.deepEqual(view.craft?.stages.map((s) => s.key), ['s1', 's2'])
  assert.equal(view.craft?.stageImages, true)
  assert.deepEqual(view.statement, { quote: 'Gốm là ký ức.', attribution: 'Nhà Trần' })
  assert.equal(view.stores?.title, 'Cửa hàng')
})

test('incomplete optional sections are left out, each independently', () => {
  const page = fullPage()
  page.aboutTeaser = { ...page.aboutTeaser!, image: null }
  page.craftProcess = { ...page.craftProcess!, stages: [page.craftProcess!.stages![0]] }
  page.brandStatement = { quote: ' ', attribution: 'Nhà Trần' }
  page.storesSection = { eyebrow: 'Ghé thăm', title: null, intro: 'Giới thiệu', image: null }
  const view = cms(resolveHomepage(page, context()))
  assert.equal(view.story, null)
  assert.equal(view.craft, null)
  assert.equal(view.statement, null)
  assert.equal(view.stores, null)
})

test('invalid optional sections are left out, each independently', () => {
  const page = fullPage()
  page.aboutTeaser = { ...page.aboutTeaser!, body: 'x'.repeat(601) }
  page.craftProcess = { ...page.craftProcess!, stages: Array.from({ length: 9 }, (_, i) => ({ _key: `k${i}`, title: `S${i}`, body: null, image: null })) }
  page.brandStatement = { quote: 'x'.repeat(201), attribution: null }
  page.storesSection = { eyebrow: null, title: 'Cửa hàng', intro: null, image: img('stores', { alt: null }) }
  const view = cms(resolveHomepage(page, context()))
  assert.equal(view.story, null)
  assert.equal(view.craft, null)
  assert.equal(view.statement, null)
  assert.equal(view.stores, null)
  assert.ok(view.hero, 'invalid optional sections never suppress the hero')
})

test('whitespace-only optional text and images without an upload produce nothing', () => {
  const page = fullPage()
  page.hero = hero({ eyebrow: '  ', subheadline: '\n\t' })
  page.aboutTeaser = { ...page.aboutTeaser!, eyebrow: ' ', detailImage: img('detail', { url: null }) }
  page.craftProcess = {
    ...page.craftProcess!,
    eyebrow: ' ',
    intro: '   ',
    stages: [
      { _key: 's1', title: 'Nhào đất', body: '  ', image: img('s1', { url: '' }) },
      { _key: 's2', title: 'Vuốt gốm', body: null, image: { url: null, alt: 'alt without upload', caption: null } },
    ],
  }
  page.brandStatement = { quote: 'Gốm là ký ức.', attribution: '  ' }
  page.storesSection = { eyebrow: ' ', title: 'Cửa hàng', intro: ' ', image: img('stores', { url: null, alt: null }) }
  const view = cms(resolveHomepage(page, context()))
  assert.equal(view.hero.eyebrow, null)
  assert.equal(view.hero.subheadline, null)
  assert.equal(view.story?.eyebrow, null)
  assert.equal(view.story?.detailImage, null)
  assert.equal(view.craft?.eyebrow, null)
  assert.equal(view.craft?.intro, null)
  assert.deepEqual(view.craft?.stages.map((s) => [s.body, s.image]), [[null, null], [null, null]])
  assert.equal(view.craft?.stageImages, false, 'no stage image: text-only cards')
  assert.equal(view.statement?.attribution, null)
  assert.equal(view.stores?.eyebrow, null)
  assert.equal(view.stores?.intro, null)
  assert.equal(view.stores?.image, null)
})

test('text is trimmed; captions are kept only when not blank', () => {
  const page = heroOnly({ hero: hero({ headline: '  Gốm  ', image: img('hero', { alt: ' Alt ', caption: '  ' }) }) })
  const view = cms(resolveHomepage(page, context()))
  assert.equal(view.hero.headline, 'Gốm')
  assert.deepEqual(view.hero.image, { url: 'https://cdn.sanity.io/images/p/d/hero.jpg', alt: 'Alt', caption: null })
})

test('empty craft stage objects are ignored; a stage title is required', () => {
  const page = fullPage()
  page.craftProcess!.stages = [
    { _key: 'empty', title: null, body: null, image: null },
    ...page.craftProcess!.stages!,
    { _key: 'blank', title: '  ', body: ' ', image: img('x', { url: null }) },
  ]
  assert.deepEqual(cms(resolveHomepage(page, context())).craft?.stages.map((s) => s.key), ['s1', 's2'])
})

test('story paragraphs split on blank lines only', () => {
  const page = fullPage()
  page.aboutTeaser!.body = '  Một\ndòng hai\n\n \n\nBa  '
  assert.deepEqual(cms(resolveHomepage(page, context())).story?.paragraphs, ['Một\ndòng hai', 'Ba'])
})

test('brand statement quotation marks typed by the editor are removed (the page adds them)', () => {
  assert.equal(stripQuoteMarks('“Gốm là ký ức.”'), 'Gốm là ký ức.')
  assert.equal(stripQuoteMarks(' "Gốm" '), 'Gốm')
  assert.equal(stripQuoteMarks('Nói “gốm” là đủ'), 'Nói “gốm” là đủ', 'inner quotes are kept')
  const page = fullPage()
  page.brandStatement = { quote: '“”', attribution: 'Nhà Trần' }
  assert.equal(cms(resolveHomepage(page, context())).statement, null, 'nothing left to quote')
})

// ── CTA ────────────────────────────────────────────────────────────────────

test('the hero CTA renders only through renderableCta; a failing CTA drops only the button', () => {
  const cta = (overrides: { label?: string; link?: Partial<SanityCta['link']> }): SanityCta => ({
    ...contactCta,
    ...overrides,
    link: { ...contactCta.link, ...overrides.link },
  })
  const external = cta({ label: 'Instagram', link: { linkType: 'external', internalLink: null, href: 'https://instagram.com/example' } })
  const cases: [string, SanityCta | null, PageAvailability, SanityCta | null][] = [
    ['contact published', contactCta, PUBLISHED, contactCta],
    ['contact unpublished', contactCta, UNPUBLISHED, null],
    ['external', external, PUBLISHED, external],
    ['unsafe URL', cta({ link: { linkType: 'external', internalLink: null, href: 'javascript:alert(1)' } }), PUBLISHED, null],
    ['first-party URL', cta({ link: { linkType: 'external', internalLink: null, href: 'https://gomnhatran.com/about' } }), PUBLISHED, null],
    ['hidden destination', cta({ link: { linkType: 'internal', internalLink: { _type: 'aboutPage', slug: null } } }), { contactPage: true, aboutPage: true }, null],
    ['hidden site page', cta({ link: { linkType: 'page', internalLink: null, page: 'collections' } }), PUBLISHED, null],
    ['unpublished reference', cta({ link: { linkType: 'internal', internalLink: null } }), PUBLISHED, null],
    ['label too long', cta({ label: 'x'.repeat(31) }), PUBLISHED, null],
    ['blank label', cta({ label: '  ' }), PUBLISHED, null],
  ]
  for (const [name, value, availability, expected] of cases) {
    const view = cms(resolveHomepage(heroOnly({ hero: hero({ cta: value }) }), context({ availability })))
    assert.deepEqual(view.hero.cta, expected, name)
    assert.equal(view.hero.headline, 'Gốm làm bằng tay', `${name}: the hero still renders`)
  }
})

test('without page availability no CTA renders', () => {
  const view = cms(resolveHomepage(heroOnly({ hero: hero({ cta: contactCta }) }), context({ availability: null })))
  assert.equal(view.hero.cta, null)
})

// ── Legacy fields ──────────────────────────────────────────────────────────

test('legacy merchandise sections and the story CTA never reach the view', () => {
  const legacy = {
    ...fullPage(),
    featuredCollections: { headline: 'Featured', collections: [{ title: 'C', slug: 'c' }] },
    featuredProducts: { headline: 'Products', products: [{ title: 'P', slug: 'p' }] },
    aboutTeaser: { ...fullPage().aboutTeaser!, cta: contactCta },
  } as SanityHomePage
  const view = cms(resolveHomepage(legacy, context()))
  assert.deepEqual(Object.keys(view).sort(), ['craft', 'hero', 'mode', 'seo', 'statement', 'stores', 'story'])
  assert.ok(view.story && !('cta' in view.story))
  assert.doesNotMatch(JSON.stringify(view), /Featured|Products|featured/)
})

// ── Stores ─────────────────────────────────────────────────────────────────

test('the stores section needs a complete section and at least one eligible store', () => {
  assert.equal(cms(resolveHomepage(fullPage(), context({ stores: [] }))).stores, null)
  assert.equal(cms(resolveHomepage(fullPage(), context({ stores: STORES.slice(0, 1) }))).stores?.groups.length, 1)
})

test('stores are grouped by kind in display order, with application-controlled labels', () => {
  const stores = cms(resolveHomepage(fullPage(), context())).stores!
  assert.deepEqual(
    stores.groups.map((g) => [g.kind, g.label, g.stores.map((s) => s.name)]),
    [
      ['boutique', 'Boutiques', ['Boutique A', 'Boutique B']],
      ['studio', 'Studio', ['Studio S']],
    ],
  )
  const one = cms(resolveHomepage(fullPage(), context({ stores: STORES.slice(0, 1) }))).stores!
  assert.equal(one.groups[0].label, 'Boutique')
})

test('group order follows each kind\'s first store; rows keep the shared display order', () => {
  // Overall order (compareStores): Studio X (0), Boutique M (1), Studio Y (2),
  // then Boutique N and Boutique O without a valid displayOrder, by name.
  const ordered = selectPublicStores([
    storeRecord({ _id: 'o', name: 'Boutique O', slug: 'o', displayOrder: null }),
    storeRecord({ _id: 'y', name: 'Studio Y', slug: 'y', kind: 'studio', displayOrder: 2 }),
    storeRecord({ _id: 'n', name: 'Boutique N', slug: 'n', displayOrder: -1 }),
    storeRecord({ _id: 'm', name: 'Boutique M', slug: 'm', displayOrder: 1 }),
    storeRecord({ _id: 'x', name: 'Studio X', slug: 'x', kind: 'studio', displayOrder: 0 }),
  ])
  const stores = cms(resolveHomepage(fullPage(), context({ stores: ordered }))).stores!
  assert.deepEqual(
    stores.groups.map((g) => [g.kind, g.stores.map((s) => s.name)]),
    [
      ['studio', ['Studio X', 'Studio Y']],
      ['boutique', ['Boutique M', 'Boutique N', 'Boutique O']],
    ],
  )
  assert.deepEqual(stores.groups.flatMap((g) => g.stores.map((s) => s.anchorId)), ['store-x', 'store-y', 'store-m', 'store-n', 'store-o'])
})

test('hidden and unconfirmed stores never appear; private locations show their area, not an address', () => {
  const stores = cms(resolveHomepage(fullPage(), context())).stores!
  const rows = stores.groups.flatMap((g) => g.stores)
  assert.deepEqual(rows.map((r) => r.id), ['a', 'b', 's'])
  const studio = rows.find((r) => r.id === 's')!
  assert.equal(studio.place, 'Area')
  assert.equal(studio.visit.statusLabel, 'Not open to visitors')
  assert.equal(studio.visit.regularHours, null)
  assert.equal(rows.find((r) => r.id === 'a')!.place, 'Address')
})

test('before the locations cutover, store links lead to /contact when it is published, otherwise nowhere', () => {
  const linked = cms(resolveHomepage(fullPage(), context())).stores!
  assert.deepEqual(linked.groups.flatMap((g) => g.stores.map((s) => s.href)), ['/contact', '/contact', '/contact'])
  assert.equal(linked.ctaHref, '/contact')

  const unlinked = cms(resolveHomepage(fullPage(), context({ availability: UNPUBLISHED }))).stores!
  assert.deepEqual(unlinked.groups.flatMap((g) => g.stores.map((s) => s.href)), [null, null, null])
  assert.equal(unlinked.ctaHref, null, 'no "Visit our stores" button without the Contact page')
})

test('after the locations cutover, store links lead to their Contact page sections', () => {
  const stores = cms(resolveHomepage(fullPage(), context({ locationsSource: 'stores' }))).stores!
  assert.deepEqual(
    stores.groups.flatMap((g) => g.stores.map((s) => s.href)),
    ['/contact#store-a', '/contact#store-b', '/contact#store-s'],
  )
  const unpublished = cms(resolveHomepage(fullPage(), context({ locationsSource: 'stores', availability: UNPUBLISHED }))).stores!
  assert.deepEqual(unpublished.groups.flatMap((g) => g.stores.map((s) => s.href)), [null, null, null])
})

test('store notices are evaluated on the supplied Vietnam date', () => {
  const stores = selectPublicStores([
    storeRecord({ notices: [{ _key: 'x', kind: 'closure', message: 'Nghỉ Tết.', startDate: '2027-02-06', endDate: '2027-02-08' }] }),
  ])
  const row = (today: string) => cms(resolveHomepage(fullPage(), context({ stores, today }))).stores!.groups[0].stores[0]
  assert.equal(row('2027-02-06').visit.closedToday, true)
  assert.equal(row('2027-02-06').visit.regularHoursLabelled, true)
  assert.equal(row('2027-02-09').visit.closedToday, false)
  assert.deepEqual(row('2027-02-09').visit.exceptions, [])
})

// ── Metadata ───────────────────────────────────────────────────────────────

test('metadata follows the rendered state', () => {
  const seo = { metaTitle: 'Title', metaDescription: 'Description', ogImage: null }
  assert.deepEqual(homepageMetadataInput(resolveHomepage(null, context())), {
    seo: null,
    fallbackDescription: FALLBACK_INTRO,
    fallbackOgImageUrl: null,
  })
  // An unrendered document's SEO is never used.
  assert.deepEqual(homepageMetadataInput(resolveHomepage({ ...heroOnly({ seo }), hero: hero({ image: null }) }, context())), {
    seo: null,
    fallbackDescription: FALLBACK_INTRO,
    fallbackOgImageUrl: null,
  })
  assert.deepEqual(homepageMetadataInput(resolveHomepage(heroOnly({ seo }), context())), {
    seo,
    fallbackDescription: 'Từ xưởng gia đình',
    fallbackOgImageUrl: 'https://cdn.sanity.io/images/p/d/hero.jpg',
  })
  assert.equal(
    homepageMetadataInput(resolveHomepage(heroOnly({ hero: hero({ subheadline: '  ' }) }), context())).fallbackDescription,
    null,
    'a blank subheadline leaves the site default description',
  )
})
