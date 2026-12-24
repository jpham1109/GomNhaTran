// imageWithAlt validation: alt text required once uploaded; empty image slots
// optional on the Homepage only; other consumers unchanged. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IMAGE_MESSAGES, requireImage, validateImageAlt, validateImageAsset } from './imageValidation'

const asset = { _type: 'image', asset: { _type: 'reference', _ref: 'image-abc-10x10-jpg' } }
const check = (documentType: string, image: Record<string, unknown>) => {
  const context = { document: { _type: documentType }, parent: image }
  return [validateImageAsset(image.asset, context), validateImageAlt(image.alt, context)].filter((r) => r !== true)
}

test('Homepage: an empty image object never blocks; an uploaded image needs alt text', () => {
  assert.deepEqual(check('homePage', { _type: 'imageWithAlt' }), [])
  assert.deepEqual(check('homePage', { _type: 'imageWithAlt', alt: 'Bình gốm' }), [])
  assert.deepEqual(check('homePage', { _type: 'imageWithAlt', asset }), [IMAGE_MESSAGES.missingAlt])
  assert.deepEqual(check('homePage', { _type: 'imageWithAlt', asset, alt: 'Bình gốm' }), [])
  assert.deepEqual(check('homePage', { _type: 'imageWithAlt', asset, alt: 'x'.repeat(126) }), [IMAGE_MESSAGES.altTooLong])
})

test('other consumers (products, collections, stores, settings, About) keep the previous rules', () => {
  for (const type of ['product', 'collection', 'store', 'siteSettings', 'aboutPage', 'collectionsPage']) {
    assert.deepEqual(check(type, { _type: 'imageWithAlt' }), [IMAGE_MESSAGES.missingAsset, IMAGE_MESSAGES.missingAlt], type)
    assert.deepEqual(check(type, { _type: 'imageWithAlt', asset }), [IMAGE_MESSAGES.missingAlt], type)
    assert.deepEqual(check(type, { _type: 'imageWithAlt', asset, alt: 'Bình gốm' }), [], type)
  }
})

test('required images (the hero) need an upload, in raw or projected shape', () => {
  assert.equal(requireImage(undefined), IMAGE_MESSAGES.requiredImage)
  assert.equal(requireImage({ _type: 'imageWithAlt' }), IMAGE_MESSAGES.requiredImage)
  assert.equal(requireImage({ _type: 'imageWithAlt', alt: 'x' }), IMAGE_MESSAGES.requiredImage)
  assert.equal(requireImage({ asset }), true)
  assert.equal(requireImage({ url: 'https://cdn.example/a.jpg' }), true)
})
