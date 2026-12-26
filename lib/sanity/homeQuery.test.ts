// Homepage query: the projected shape, published-only reads and legacy-field
// exclusion, evaluated with groq-js (Sanity's GROQ engine, installed with
// `sanity`) against an in-memory dataset. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, parse } from 'groq-js'
import { resolveHomepage } from '../home/homepage'
import { sectionState, type SectionKind } from '../home/sections'
import type { SanityHomePage } from './types'

process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??= 'test'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const queries: typeof import('./queries') = require('./queries')

const asset = (id: string) => ({ _id: id, _type: 'sanity.imageAsset', url: `https://cdn.sanity.io/images/p/d/${id}.jpg` })
const image = (assetId: string | null, alt: string, extra: Record<string, unknown> = {}) => ({
  _type: 'imageWithAlt',
  ...(assetId ? { asset: { _type: 'image', asset: { _type: 'reference', _ref: assetId } } } : {}),
  alt,
  ...extra,
})
const contactCta = { _type: 'cta', label: 'Ghé thăm', link: { _type: 'link', linkType: 'internal', internalLink: { _type: 'reference', _ref: 'contactPage' } } }

const published = {
  _id: 'homePage',
  _type: 'homePage',
  hero: { _type: 'hero', eyebrow: 'Bát Tràng', headline: 'Gốm làm bằng tay', subheadline: 'Từ xưởng gia đình', image: image('image-hero', 'Bình gốm'), cta: contactCta },
  aboutTeaser: {
    _type: 'teaserSection',
    eyebrow: 'Câu chuyện',
    headline: 'Ba thế hệ',
    body: 'Đoạn một.\n\nĐoạn hai.',
    image: image('image-story', 'Xưởng'),
    detailImage: image(null, 'Chưa tải ảnh'),
    // Legacy: never projected.
    cta: { _type: 'cta', label: 'Câu chuyện', link: { _type: 'link', linkType: 'internal', internalLink: { _type: 'reference', _ref: 'aboutPage' } } },
  },
  craftProcess: {
    _type: 'homeCraftSection',
    title: 'Quy trình',
    stages: [
      { _key: 's1', _type: 'homeCraftStage', title: 'Nhào đất', body: 'Mô tả', image: image('image-s1', 'Nhào đất', { caption: 'Chú thích' }) },
      { _key: 's2', _type: 'homeCraftStage', title: 'Vuốt gốm' },
    ],
  },
  brandStatement: { _type: 'homeBrandStatement', quote: 'Gốm là ký ức.', attribution: 'Nhà Trần' },
  storesSection: { _type: 'homeStoresSection', title: 'Cửa hàng' },
  seo: { _type: 'seo', metaTitle: 'Gốm Nhà Trần', metaDescription: 'Mô tả', ogImage: image('image-og', 'OG') },
  // Legacy merchandise sections: never projected.
  featuredCollections: { _type: 'featuredCollectionsSection', headline: 'BST', collections: [{ _type: 'reference', _ref: 'collection-1', _key: 'c' }] },
  featuredProducts: { _type: 'featuredProductsSection', headline: 'SP', products: [{ _type: 'reference', _ref: 'product-1', _key: 'p' }] },
}

const dataset = [
  published,
  { ...published, _id: 'drafts.homePage', hero: { ...published.hero, headline: 'Bản nháp' } },
  // A legacy duplicate of the type never stands in for the canonical document.
  { ...published, _id: 'homePage-legacy', hero: { ...published.hero, headline: 'Bản cũ' } },
  { _id: 'contactPage', _type: 'contactPage' },
  { _id: 'aboutPage', _type: 'aboutPage' },
  { _id: 'collection-1', _type: 'collection', title: 'BST', slug: { current: 'bst' } },
  { _id: 'product-1', _type: 'product', title: 'SP', slug: { current: 'sp' } },
  ...['image-hero', 'image-story', 'image-s1', 'image-og'].map(asset),
]

async function run(documents: unknown[]): Promise<SanityHomePage | null> {
  const result = await evaluate(parse(queries.HOME_PAGE_QUERY), { dataset: documents })
  return (await result.get()) as SanityHomePage | null
}

const url = (id: string) => `https://cdn.sanity.io/images/p/d/${id}.jpg`

test('HOME_PAGE_QUERY projects exactly the rendered fields of the canonical published document', async () => {
  assert.deepEqual(await run(dataset), {
    hero: {
      eyebrow: 'Bát Tràng',
      headline: 'Gốm làm bằng tay',
      subheadline: 'Từ xưởng gia đình',
      image: { url: url('image-hero'), alt: 'Bình gốm', caption: null },
      cta: { label: 'Ghé thăm', link: { linkType: 'internal', page: null, internalLink: { _type: 'contactPage', slug: null }, href: null } },
    },
    aboutTeaser: {
      eyebrow: 'Câu chuyện',
      headline: 'Ba thế hệ',
      body: 'Đoạn một.\n\nĐoạn hai.',
      image: { url: url('image-story'), alt: 'Xưởng', caption: null },
      detailImage: { url: null, alt: 'Chưa tải ảnh', caption: null },
    },
    craftProcess: {
      eyebrow: null,
      title: 'Quy trình',
      intro: null,
      stages: [
        { _key: 's1', title: 'Nhào đất', body: 'Mô tả', image: { url: url('image-s1'), alt: 'Nhào đất', caption: 'Chú thích' } },
        { _key: 's2', title: 'Vuốt gốm', body: null, image: null },
      ],
    },
    brandStatement: { quote: 'Gốm là ký ức.', attribution: 'Nhà Trần' },
    storesSection: { eyebrow: null, title: 'Cửa hàng', intro: null, image: null },
    seo: { metaTitle: 'Gốm Nhà Trần', metaDescription: 'Mô tả', ogImage: { url: url('image-og'), alt: 'OG', caption: null } },
  })
})

test('legacy merchandise sections and the story CTA are not projected', async () => {
  const result = (await run(dataset)) as Record<string, unknown>
  assert.ok(!('featuredCollections' in result) && !('featuredProducts' in result))
  assert.ok(!('cta' in (result.aboutTeaser as Record<string, unknown>)))
  const q = queries.HOME_PAGE_QUERY
  assert.doesNotMatch(q, /featuredCollections|featuredProducts|collections\[\]->|products\[\]->/)
  const story = q.slice(q.indexOf('"aboutTeaser"'), q.indexOf('"craftProcess"'))
  assert.doesNotMatch(story, /cta/)
})

test('HOME_PAGE_QUERY reads only the canonical published document', async () => {
  const q = queries.HOME_PAGE_QUERY
  assert.match(q, /\*\[_id == "homePage" && _type == "homePage"\]\[0\]/)
  assert.doesNotMatch(q, /drafts\.|perspective|path\(/)
  // A draft alone (never published) and a legacy duplicate never render.
  assert.equal(await run(dataset.filter((d) => (d as { _id: string })._id !== 'homePage')), null)
})

test('every image slot uses the shared image projection', () => {
  const q = queries.HOME_PAGE_QUERY.replace(/\s+/g, ' ')
  const slots = q.match(/"(image|detailImage|ogImage)": [a-zA-Z]+ \{ "url": asset\.asset->url, alt, caption \}/g) ?? []
  assert.equal(slots.length, 6, 'hero, story image, story detail, stage, stores, SEO')
  assert.equal((q.match(/"(image|detailImage|ogImage)":/g) ?? []).length, 6)
})

test('raw and projected documents give the same section states; the projection resolves to the full page', async () => {
  const projected = (await run(dataset))!
  const pairs: [SectionKind, unknown, unknown][] = [
    ['hero', published.hero, projected.hero],
    ['story', published.aboutTeaser, projected.aboutTeaser],
    ['craft', published.craftProcess, projected.craftProcess],
    ['brandStatement', published.brandStatement, projected.brandStatement],
    ['stores', published.storesSection, projected.storesSection],
  ]
  for (const [kind, raw, shaped] of pairs) assert.deepEqual(sectionState(kind, shaped), sectionState(kind, raw), kind)

  const view = resolveHomepage(projected, { availability: { contactPage: true, aboutPage: true }, stores: [], locationsSource: 'contactPage', today: '2027-02-06' })
  assert.equal(view.mode, 'cms')
  if (view.mode !== 'cms') return
  assert.equal(view.hero.cta?.label, 'Ghé thăm')
  assert.equal(view.story?.detailImage, null, 'an image slot without an upload renders nothing')
  assert.equal(view.craft?.stages.length, 2)
  assert.equal(view.stores, null, 'no eligible stores')
})

test('getHomePage is cached per request and tagged for revalidation', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, 'queries.ts'), 'utf8') as string
  assert.match(source, /export const getHomePage = cache\(async function getHomePage\(\): Promise<SanityHomePage \| null> \{\s*return sanityFetch<SanityHomePage \| null>\(\{\s*query: HOME_PAGE_QUERY,\s*tags: \['homePage'\],/)
})
