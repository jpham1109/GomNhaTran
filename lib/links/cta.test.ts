// CTA state checks (raw Studio and projected shapes). Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INTERNAL_LINK_TYPES, ctaState, internalTargetComplete, linkHasTarget } from './cta'
import { documentLinkPolicy, isNavigable } from './navigationPolicy'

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

test('internal destinations: raw references need a nonblank _ref, projections a recognised type', () => {
  const malformed = [
    { _type: 'reference' }, // raw, no _ref
    { _type: 'reference', _ref: '' },
    { _type: 'reference', _ref: '   ' },
    { _type: 'reference', _ref: 42 },
    { _type: 'reference', _ref: null, _weak: true },
    { _ref: '' }, // raw without _type
    { _type: 'contactPage', _ref: '' }, // carries _ref, so read as raw
    { _type: 'blogPost', slug: 'x' }, // unknown projected type
    { _type: '', slug: null },
    { slug: 'bat-trang' }, // no type at all
    {}, null, 'contactPage', 42, [],
  ]
  for (const ref of malformed) {
    assert.equal(internalTargetComplete(ref), false, JSON.stringify(ref))
    assert.equal(ctaState({ label: 'Xem', link: { linkType: 'internal', internalLink: ref } }), 'partial', JSON.stringify(ref))
  }
  const valid = [
    { _type: 'reference', _ref: 'contactPage' }, // strong (legacy shape)
    { _type: 'reference', _ref: 'x', _weak: true },
    { _ref: 'contactPage' },
    { _type: 'contactPage', slug: null }, // projected singletons
    { _type: 'aboutPage', slug: null },
    { _type: 'product', slug: 'binh' },
  ]
  for (const ref of valid) {
    assert.equal(internalTargetComplete(ref), true, JSON.stringify(ref))
    assert.equal(ctaState({ label: 'Xem', link: { linkType: 'internal', internalLink: ref } }), 'complete', JSON.stringify(ref))
  }
})

test('destination completeness is separate from navigation availability', () => {
  // Complete, but the site will not link there (hidden by policy, or unpublished).
  const about = { linkType: 'internal', internalLink: { _type: 'aboutPage', slug: null }, href: null }
  const contact = { linkType: 'internal', internalLink: { _type: 'contactPage', slug: null }, href: null }
  assert.equal(linkHasTarget(about), true)
  assert.equal(isNavigable(about as never, { contactPage: true, aboutPage: true }), false)
  assert.equal(linkHasTarget(contact), true)
  assert.equal(isNavigable(contact as never, { contactPage: false, aboutPage: false }), false)
  assert.equal(isNavigable(contact as never, { contactPage: true, aboutPage: false }), true)
  // Every referenceable type has a navigation policy (none falls through as unknown).
  for (const type of INTERNAL_LINK_TYPES) assert.notEqual(documentLinkPolicy(type), null, type)
})
