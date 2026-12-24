// CTA state checks (raw Studio and projected shapes). Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ctaState, linkHasTarget } from './cta'

test('an untouched CTA, including the Studio default link type, is absent', () => {
  for (const cta of [undefined, null, {}, { _type: 'cta' }, { _type: 'cta', link: { _type: 'link', linkType: 'internal' } }, { label: '  ', link: { linkType: 'external', href: '' } }, 'cta', 42, []]) {
    assert.equal(ctaState(cta), 'absent', JSON.stringify(cta))
  }
})

test('a label without a destination, or a destination without a label, is partial', () => {
  assert.equal(ctaState({ label: 'Xem', link: { linkType: 'internal' } }), 'partial')
  assert.equal(ctaState({ link: { linkType: 'external', href: 'https://example.com' } }), 'partial')
  assert.equal(ctaState({ label: 'Xem' }), 'partial')
})

test('complete CTAs: raw references and projected destinations', () => {
  assert.equal(ctaState({ label: 'Xem', link: { linkType: 'internal', internalLink: { _type: 'reference', _ref: 'contactPage' } } }), 'complete')
  assert.equal(ctaState({ label: 'Xem', link: { linkType: 'internal', internalLink: { _type: 'contactPage', slug: null } } }), 'complete')
  assert.equal(ctaState({ label: 'Xem', link: { linkType: 'page', page: 'collections' } }), 'complete')
  assert.equal(ctaState({ label: 'Xem', link: { linkType: 'external', href: 'https://example.com' } }), 'complete')
  // A projected reference to an unpublished document dereferences to null.
  assert.equal(ctaState({ label: 'Xem', link: { linkType: 'internal', internalLink: null } }), 'partial')
})

test('stale destinations of an inactive link type never count', () => {
  const stale = { linkType: 'external', internalLink: { _ref: 'contactPage' }, page: 'collections' }
  assert.equal(linkHasTarget(stale), false)
  assert.equal(ctaState({ label: 'Xem', link: stale }), 'partial')
  assert.equal(linkHasTarget({ linkType: 'internal', href: 'https://example.com' }), false)
  assert.equal(linkHasTarget({ linkType: 'mystery', href: 'https://example.com' }), false, 'unknown link types have no destination')
})
