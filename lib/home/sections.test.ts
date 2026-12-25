// Homepage section states (absent, incomplete, invalid, complete) in raw
// Studio and GROQ-projected shapes. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IMAGE_ALT_MAX } from '../../sanity/imageValidation'
import { CTA_LABEL_MAX } from '../links/cta'
import { renderableCta } from '../links/navigationPolicy'
import { HOME_LIMITS, IMAGE_LIMITS, hasImageAsset, imageState, sectionState } from './sections'

// Raw Studio image and its projected equivalent.
const raw = (alt?: string) => ({ _type: 'imageWithAlt', asset: { _type: 'image', asset: { _type: 'reference', _ref: 'image-abc-10x10-jpg' } }, ...(alt === undefined ? {} : { alt }) })
const projected = (alt: string | null) => ({ url: 'https://cdn.example/image.jpg', alt, caption: null })
const emptyImage = { _type: 'imageWithAlt' }
const status = (kind: Parameters<typeof sectionState>[0], value: unknown) => sectionState(kind, value).status

test('image state: raw and projected shapes; empty image objects are absent', () => {
  assert.equal(hasImageAsset(raw('Bình gốm')), true)
  assert.equal(hasImageAsset(projected('Bình gốm')), true)
  for (const image of [undefined, null, emptyImage, { _type: 'imageWithAlt', alt: 'Bình gốm' }, { asset: { _type: 'image' } }, { url: '' }, 'x']) {
    assert.equal(imageState(image), 'absent', JSON.stringify(image))
  }
  assert.equal(imageState(raw()), 'missingAlt')
  assert.equal(imageState(raw('  ')), 'missingAlt')
  assert.equal(imageState(projected(null)), 'missingAlt')
  assert.equal(imageState(raw('Bình gốm')), 'complete')
  assert.equal(imageState(projected('Bình gốm')), 'complete')
})

test('absent: missing or nothing meaningful, including empty images, stages and default CTAs', () => {
  for (const value of [undefined, null, {}, { _type: 'teaserSection' }, { headline: '  ', body: '', image: emptyImage }]) {
    assert.equal(status('story', value), 'absent', JSON.stringify(value))
  }
  assert.equal(status('story', { cta: { _type: 'cta', label: 'Câu chuyện', link: { linkType: 'internal' } } }), 'absent', 'the inactive story CTA is not content')
  assert.equal(status('craft', { stages: [{ _key: 'a', _type: 'homeCraftStage' }, { _key: 'b', image: emptyImage }] }), 'absent')
  assert.equal(status('stores', { image: emptyImage }), 'absent')
  assert.equal(status('hero', { cta: { _type: 'cta', link: { linkType: 'internal' } } }), 'absent')
})

test('hero: complete with headline and image; an image is needed to be complete', () => {
  assert.equal(status('hero', { headline: 'Gốm Nhà Trần', image: raw('Xưởng gốm') }), 'complete')
  assert.equal(status('hero', { headline: 'Gốm Nhà Trần', image: projected('Xưởng gốm') }), 'complete')
  assert.deepEqual(sectionState('hero', { headline: 'Gốm Nhà Trần' }).missing, ['image'])
  assert.deepEqual(sectionState('hero', { headline: 'Gốm Nhà Trần', image: emptyImage }).missing, ['image'])
  assert.equal(status('hero', { headline: 'Gốm Nhà Trần', image: raw() }), 'invalid', 'uploaded image without alt')
  assert.equal(status('hero', { headline: 'x'.repeat(61), image: raw('a') }), 'invalid')
  assert.equal(status('hero', { headline: 'G', image: raw('a'), cta: { label: 'Xem', link: { linkType: 'internal' } } }), 'complete', 'a partial CTA is a Studio error on the CTA, not a hero state')
})

test('story: headline, body and image; the detail image is optional but needs alt text once uploaded', () => {
  const complete = { headline: 'Câu chuyện', body: 'Đoạn một.\n\nĐoạn hai.', image: raw('Bàn xoay') }
  assert.equal(status('story', complete), 'complete')
  assert.equal(status('story', { ...complete, detailImage: emptyImage }), 'complete')
  assert.equal(status('story', { ...complete, detailImage: raw() }), 'invalid')
  assert.deepEqual(sectionState('story', { headline: 'Câu chuyện' }), { status: 'incomplete', missing: ['body', 'image'], problems: [] })
  assert.equal(status('story', { ...complete, body: 'x'.repeat(HOME_LIMITS.storyBody + 1) }), 'invalid')
  assert.equal(status('story', { ...complete, body: 'x'.repeat(HOME_LIMITS.storyBody) }), 'complete')
})

test('craft: title and 2–8 named stages; unfinished stages make it incomplete, never invalid', () => {
  const stage = (title?: string, extra: object = {}) => ({ _key: title ?? 'k', ...(title ? { title } : {}), ...extra })
  const stages = (n: number) => Array.from({ length: n }, (_, i) => stage(`Công đoạn ${i + 1}`))
  assert.equal(status('craft', { title: 'Quy trình', stages: stages(2) }), 'complete')
  assert.equal(status('craft', { title: 'Quy trình', stages: stages(8) }), 'complete')
  assert.deepEqual(sectionState('craft', { title: 'Quy trình', stages: stages(1) }).missing, ['stages'])
  assert.equal(status('craft', { title: 'Quy trình', stages: stages(9) }), 'invalid')
  // An unfinished stage (text or image but no title) is incomplete, not an error.
  const unfinished = { title: 'Quy trình', stages: [...stages(2), stage(undefined, { body: 'Phơi khô' })] }
  assert.deepEqual(sectionState('craft', unfinished), { status: 'incomplete', missing: ['stageTitle'], problems: [] })
  // Empty stage objects are ignored.
  assert.equal(status('craft', { title: 'Quy trình', stages: [...stages(2), { _key: 'e', _type: 'homeCraftStage' }] }), 'complete')
  // Stage text and image are optional; an uploaded stage image needs alt text.
  assert.equal(status('craft', { title: 'Q', stages: [stage('A', { image: emptyImage }), stage('B', { body: 'Nung' })] }), 'complete')
  assert.equal(status('craft', { title: 'Q', stages: [stage('A', { image: raw() }), stage('B')] }), 'invalid')
  assert.deepEqual(sectionState('craft', { stages: stages(3) }).missing, ['title'])
})

test('brand statement and stores', () => {
  assert.equal(status('brandStatement', { quote: 'Đất, nước, lửa.' }), 'complete')
  assert.deepEqual(sectionState('brandStatement', { attribution: 'Gia đình Trần' }).missing, ['quote'])
  assert.equal(status('brandStatement', { quote: 'x'.repeat(201) }), 'invalid')
  assert.equal(status('stores', { title: 'Ghé thăm' }), 'complete')
  assert.deepEqual(sectionState('stores', { intro: 'Hai cửa hàng' }).missing, ['title'])
  assert.equal(status('stores', { title: 'Ghé thăm', image: raw() }), 'invalid')
})

test('malformed values never throw', () => {
  for (const kind of ['hero', 'story', 'craft', 'brandStatement', 'stores'] as const) {
    for (const value of [42, 'x', [], [null], { stages: 'x' }, { stages: [null, 1, 'a'] }, { image: 'x' }, { headline: 42 }]) {
      assert.doesNotThrow(() => sectionState(kind, value), `${kind} ${JSON.stringify(value)}`)
    }
  }
})

// Raw Studio values and their GROQ projections (asset.asset->url → null when nothing is uploaded).
const rawAltOnly = { _type: 'imageWithAlt', alt: 'Bình gốm' }
const projectedAltOnly = { url: null, alt: 'Bình gốm', caption: null }
const rawUploading = { _type: 'imageWithAlt', alt: 'Bình gốm', asset: { _type: 'image', _upload: { progress: 40 } } }
const rawRefWithoutId = { _type: 'imageWithAlt', alt: 'Bình gốm', caption: 'Chú thích', asset: { _type: 'image', asset: { _type: 'reference' } } }
const projectedEmpty = { url: null, alt: null, caption: null }
const unuploaded: [string, unknown, unknown][] = [
  ['alt only', rawAltOnly, projectedAltOnly],
  ['empty image object', emptyImage, projectedEmpty],
  ['unfinished upload', rawUploading, projectedAltOnly],
  ['asset without a reference id', rawRefWithoutId, { url: null, alt: 'Bình gốm', caption: 'Chú thích' }],
]

test('an image slot without an upload is absent in both shapes, wherever it is', () => {
  for (const [name, rawImage, projectedImage] of unuploaded) {
    assert.equal(imageState(rawImage), 'absent', `${name} (raw)`)
    assert.equal(imageState(projectedImage), 'absent', `${name} (projected)`)
    const cases: [Parameters<typeof sectionState>[0], (image: unknown) => unknown][] = [
      ['hero', (image) => ({ image })],
      ['story', (image) => ({ image, detailImage: image })],
      ['stores', (image) => ({ image })],
      ['craft', (image) => ({ stages: [{ _key: 'a', image }, { _key: 'b', image }] })],
    ]
    for (const [kind, section] of cases) {
      const fromRaw = sectionState(kind, section(rawImage))
      assert.deepEqual(fromRaw, sectionState(kind, section(projectedImage)), `${kind}: ${name}`)
      assert.equal(fromRaw.status, 'absent', `${kind}: ${name} alone is not content`)
    }
    // Next to real content, the slot still counts as missing, never as invalid.
    const story = (image: unknown) => sectionState('story', { headline: 'Câu chuyện', body: 'Đoạn.', image })
    assert.deepEqual(story(rawImage), { status: 'incomplete', missing: ['image'], problems: [] }, name)
    assert.deepEqual(story(projectedImage), story(rawImage), name)
    // A craft stage whose only content is an unuploaded image is not started.
    const craft = (image: unknown) => sectionState('craft', { title: 'Quy trình', stages: [{ _key: 'a', title: 'Nhào đất' }, { _key: 'b', title: 'Nung' }, { _key: 'c', image }] })
    assert.equal(craft(rawImage).status, 'complete', `${name}: stage ignored (raw)`)
    assert.deepEqual(craft(projectedImage), craft(rawImage), name)
  }
})

test('section state: limits on the section own content, shared with the Studio', () => {
  const hero = { headline: 'Gốm Nhà Trần', image: raw('Xưởng gốm') }
  assert.equal(status('hero', { ...hero, image: raw('x'.repeat(IMAGE_LIMITS.alt)) }), 'complete')
  assert.deepEqual(sectionState('hero', { ...hero, image: raw('x'.repeat(IMAGE_LIMITS.alt + 1)) }).problems, ['imageAltTooLong'])
  assert.deepEqual(sectionState('hero', { ...hero, image: projected('x'.repeat(IMAGE_LIMITS.alt + 1)) }).problems, ['imageAltTooLong'])
  assert.deepEqual(sectionState('story', { headline: 'C', body: 'B', image: raw('a'), detailImage: { ...raw('a'), caption: 'x'.repeat(IMAGE_LIMITS.caption + 1) } }).problems, ['detailImageCaptionTooLong'])
  assert.deepEqual(
    sectionState('craft', { title: 'Q', stages: [{ _key: 'a', title: 'A', image: raw('x'.repeat(IMAGE_LIMITS.alt + 1)) }, { _key: 'b', title: 'B' }] }).problems,
    ['stageImageAltTooLong'],
  )
  assert.equal(IMAGE_LIMITS.alt, IMAGE_ALT_MAX, 'the Studio uses the same alt limit')
})

test('the optional hero CTA never changes the hero state (PR 5 drops only the button)', () => {
  const hero = { headline: 'Gốm Nhà Trần', image: raw('Xưởng gốm') }
  const ctas = [
    { label: 'Xem', link: { linkType: 'internal' } }, // partial
    { label: 'Xem', link: { linkType: 'internal', internalLink: { _type: 'reference' } } }, // malformed reference
    { label: 'x'.repeat(CTA_LABEL_MAX + 1), link: { linkType: 'page', page: 'collections' } }, // label too long
    { label: 'Xem', link: { linkType: 'external', href: 'javascript:alert(1)' } }, // unsafe URL
    { label: 'Xem', link: { linkType: 'internal', internalLink: { _type: 'aboutPage', slug: null } } }, // hidden destination
    { label: 'Xem', link: { linkType: 'internal', internalLink: null } }, // unpublished destination (projected)
  ]
  for (const cta of ctas) {
    assert.deepEqual(sectionState('hero', { ...hero, cta }), { status: 'complete', missing: [], problems: [] }, JSON.stringify(cta))
    assert.equal(renderableCta(cta, { contactPage: true, aboutPage: true }), null, `button left out: ${JSON.stringify(cta)}`)
  }
  // An incomplete hero stays incomplete, whatever its CTA.
  assert.equal(status('hero', { headline: 'Gốm Nhà Trần', cta: { label: 'Xem', link: { linkType: 'page', page: 'collections' } } }), 'incomplete')
})
