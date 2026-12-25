// Studio CTA and link validation: optional CTAs, strict navigation, inactive
// legacy fields, stale destinations, destination warnings. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CTA_MESSAGES,
  ctaDestinationWarning,
  validateCtaLabel,
  validateCtaLink,
  validateLinkTarget,
  validateLinkType,
} from './ctaValidation'
import type { PathSegment } from './validationPaths'

const emptyCta = { _type: 'cta', link: { _type: 'link', linkType: 'internal' } }

/** Runs every CTA/link rule for the CTA at `ctaPath` and returns the errors. */
function ctaErrors(document: Record<string, unknown>, ctaPath: PathSegment[]): string[] {
  const at = (path: PathSegment[]) => path.reduce<unknown>((v, s) => (v as Record<string, unknown>)?.[s as string], document)
  const cta = at(ctaPath) as Record<string, unknown>
  const link = (cta?.link ?? undefined) as Record<string, unknown> | undefined
  const results = [
    validateCtaLabel(cta?.label, { document, path: [...ctaPath, 'label'], parent: cta }),
    validateCtaLink(link, { document, path: [...ctaPath, 'link'], parent: cta }),
  ]
  if (link) {
    results.push(validateLinkType(link.linkType, { document, path: [...ctaPath, 'link', 'linkType'], parent: link }))
    for (const kind of ['internal', 'page', 'external'] as const) {
      const field = { internal: 'internalLink', page: 'page', external: 'href' }[kind]
      results.push(validateLinkTarget(kind)(link[field], { document, path: [...ctaPath, 'link', field], parent: link }))
    }
  }
  return results.filter((r): r is string => r !== true)
}

test('an empty default CTA is absent: no errors (the current Homepage and About drafts)', () => {
  assert.deepEqual(ctaErrors({ _type: 'aboutPage', hero: { cta: emptyCta } }, ['hero', 'cta']), [])
  assert.deepEqual(ctaErrors({ _type: 'homePage', hero: { cta: emptyCta } }, ['hero', 'cta']), [])
  assert.deepEqual(ctaErrors({ _type: 'collectionsPage', emptyCta: { _type: 'cta' } }, ['emptyCta']), [])
})

test('partial CTAs report precisely what is missing', () => {
  const doc = (cta: unknown) => ({ _type: 'homePage', hero: { cta } })
  assert.deepEqual(ctaErrors(doc({ _type: 'cta', label: 'Xem', link: { _type: 'link', linkType: 'internal' } }), ['hero', 'cta']), [CTA_MESSAGES.missingInternal])
  assert.deepEqual(ctaErrors(doc({ _type: 'cta', label: 'Xem', link: { _type: 'link', linkType: 'page' } }), ['hero', 'cta']), [CTA_MESSAGES.missingPage])
  assert.deepEqual(ctaErrors(doc({ _type: 'cta', label: 'Xem', link: { _type: 'link', linkType: 'external' } }), ['hero', 'cta']), [CTA_MESSAGES.missingHref])
  assert.deepEqual(ctaErrors(doc({ _type: 'cta', label: 'Xem' }), ['hero', 'cta']), [CTA_MESSAGES.missingLinkType])
  assert.deepEqual(
    ctaErrors(doc({ _type: 'cta', link: { _type: 'link', linkType: 'external', href: 'https://example.com' } }), ['hero', 'cta']),
    [CTA_MESSAGES.missingLabel],
  )
  assert.deepEqual(ctaErrors(doc({ _type: 'cta', label: 'x'.repeat(31), link: { _type: 'link', linkType: 'page', page: 'collections' } }), ['hero', 'cta']), [CTA_MESSAGES.labelTooLong])
  assert.deepEqual(ctaErrors(doc({ _type: 'cta', label: 'Xem', link: { _type: 'link', linkType: 'page', page: 'collections' } }), ['hero', 'cta']), [])
})

test('switching link type: a stale destination never satisfies the active type', () => {
  const cta = { _type: 'cta', label: 'Xem', link: { _type: 'link', linkType: 'external', internalLink: { _type: 'reference', _ref: 'contactPage' }, page: 'collections' } }
  assert.deepEqual(ctaErrors({ _type: 'homePage', hero: { cta } }, ['hero', 'cta']), [CTA_MESSAGES.missingHref])
})

test('navigation links stay strict, independently of optional CTAs', () => {
  const nav = (link: Record<string, unknown>) => {
    const document = { _type: 'navigation', mainNav: [{ _key: 'a', _type: 'navItem', label: 'Liên hệ', link }] }
    const path = (field: string): PathSegment[] => ['mainNav', { _key: 'a' }, 'link', field]
    return [
      validateLinkType(link.linkType, { document, path: path('linkType'), parent: link }),
      validateLinkTarget('internal')(link.internalLink, { document, path: path('internalLink'), parent: link }),
      validateLinkTarget('page')(link.page, { document, path: path('page'), parent: link }),
      validateLinkTarget('external')(link.href, { document, path: path('href'), parent: link }),
    ].filter((r) => r !== true)
  }
  assert.deepEqual(nav({ _type: 'link', linkType: 'internal' }), [CTA_MESSAGES.missingInternal], 'the default link type still needs a page')
  assert.deepEqual(nav({ _type: 'link' }), ['Chọn loại đích đến.'])
  assert.deepEqual(nav({ _type: 'link', linkType: 'external', internalLink: { _ref: 'contactPage' } }), [CTA_MESSAGES.missingHref], 'stale destination')
  assert.deepEqual(nav({ _type: 'link', linkType: 'internal', internalLink: { _type: 'reference', _ref: 'contactPage' } }), [])
  // Malformed references never satisfy navigation.
  for (const internalLink of [{ _type: 'reference' }, { _type: 'reference', _ref: '  ' }, { _ref: '' }]) {
    assert.deepEqual(nav({ _type: 'link', linkType: 'internal', internalLink }), [CTA_MESSAGES.missingInternal], JSON.stringify(internalLink))
  }
  assert.deepEqual(nav({ _type: 'link', linkType: 'external', href: 'javascript:alert(1)' }), [CTA_MESSAGES.unsafeHref])
  assert.deepEqual(nav({ _type: 'link', linkType: 'external', href: 'https://example.com' }), [])
})

test('CTAs: malformed references are missing destinations; unsafe addresses are errors', () => {
  const doc = (link: Record<string, unknown>) => ({ _type: 'homePage', hero: { cta: { _type: 'cta', label: 'Xem', link: { _type: 'link', ...link } } } })
  for (const internalLink of [{ _type: 'reference' }, { _type: 'reference', _ref: '' }, { _type: 'blogPost', slug: 'x' }]) {
    assert.deepEqual(ctaErrors(doc({ linkType: 'internal', internalLink }), ['hero', 'cta']), [CTA_MESSAGES.missingInternal], JSON.stringify(internalLink))
  }
  assert.deepEqual(ctaErrors(doc({ linkType: 'internal', internalLink: { _type: 'reference', _ref: 'contactPage' } }), ['hero', 'cta']), [])
  for (const href of ['javascript:alert(1)', 'data:text/html,x', 'vbscript:x']) {
    assert.deepEqual(ctaErrors(doc({ linkType: 'external', href }), ['hero', 'cta']), [CTA_MESSAGES.unsafeHref], href)
  }
  // Without a label, a reference-only CTA is partial: only the label is asked for.
  const unlabelled = { _type: 'homePage', hero: { cta: { _type: 'cta', link: { _type: 'link', linkType: 'internal', internalLink: { _type: 'reference' } } } } }
  assert.deepEqual(ctaErrors(unlabelled, ['hero', 'cta']), [], 'a reference without _ref is no destination, so the CTA is absent')
})

test('the hidden legacy story CTA is never validated, whatever it holds', () => {
  for (const cta of [emptyCta, { _type: 'cta', label: 'Câu chuyện', link: { _type: 'link', linkType: 'internal' } }, { _type: 'cta', label: 'x'.repeat(80) }]) {
    assert.deepEqual(ctaErrors({ _type: 'homePage', aboutTeaser: { cta } }, ['aboutTeaser', 'cta']), [], JSON.stringify(cta))
  }
  // The same CTA elsewhere is validated.
  assert.notDeepEqual(ctaErrors({ _type: 'homePage', hero: { cta: { _type: 'cta', label: 'Câu chuyện', link: { _type: 'link', linkType: 'internal' } } } }, ['hero', 'cta']), [])
})

test('validators never modify the values they check', () => {
  const document = { _type: 'homePage', aboutTeaser: { cta: { _type: 'cta', label: 'x', link: { _type: 'link', linkType: 'internal' } } }, hero: { cta: emptyCta } }
  const before = JSON.stringify(document)
  ctaErrors(document, ['aboutTeaser', 'cta'])
  ctaErrors(document, ['hero', 'cta'])
  assert.equal(JSON.stringify(document), before)
})

test('complete CTAs to destinations the site does not link to yet get a warning', async () => {
  const types: Record<string, string> = { about: 'aboutPage', contact: 'contactPage', coll: 'collection', prod: 'product' }
  const lookup = async (id: string) => types[id] ?? null
  const internal = (ref: string) => ({ label: 'Xem', link: { linkType: 'internal', internalLink: { _ref: ref } } })
  assert.equal(await ctaDestinationWarning(internal('about'), lookup), CTA_MESSAGES.hiddenDestination)
  assert.equal(await ctaDestinationWarning(internal('coll'), lookup), CTA_MESSAGES.hiddenDestination)
  assert.equal(await ctaDestinationWarning(internal('prod'), lookup), CTA_MESSAGES.hiddenDestination)
  assert.equal(await ctaDestinationWarning(internal('contact'), lookup), true)
  assert.equal(await ctaDestinationWarning({ label: 'Xem', link: { linkType: 'page', page: 'collections' } }, lookup), CTA_MESSAGES.hiddenDestination)
  assert.equal(await ctaDestinationWarning({ label: 'Xem', link: { linkType: 'external', href: 'https://www.gomnhatran.com/x' } }, lookup), CTA_MESSAGES.firstPartyUrl)
  assert.equal(await ctaDestinationWarning({ label: 'Xem', link: { linkType: 'external', href: 'https://example.com' } }, lookup), true)
  assert.equal(await ctaDestinationWarning(emptyCta, lookup), true, 'absent CTAs get no warning')
  assert.equal(await ctaDestinationWarning({ label: 'Xem', link: { linkType: 'internal', internalLink: { _type: 'reference' } } }, lookup), true, 'incomplete references are not looked up')
  assert.equal(await ctaDestinationWarning(internal('about'), async () => { throw new Error('offline') }), true, 'lookup failures stay silent')
})
