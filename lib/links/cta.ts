/**
 * Call-to-action state, shared by Studio validation (sanity/ctaValidation.ts)
 * and, from PR 5, rendering. Accepts both shapes a CTA takes:
 *  - raw Studio documents: `internalLink` is a reference `{ _type: 'reference',
 *    _ref }` (strong, or weak with `_weak: true`); it needs a nonblank `_ref`;
 *  - GROQ projections (CTA_FIELDS in lib/sanity/queries.ts): `internalLink`
 *    is the dereferenced `{ _type, slug }`, or null when unpublished; it needs
 *    a recognised document type (INTERNAL_LINK_TYPES).
 *
 * This module answers only "is the CTA filled in?" (destination
 * completeness). Whether the site may link there (policy, publication, URL
 * safety) is navigation availability, decided separately by
 * lib/links/navigationPolicy.ts (renderableCta).
 *
 * Only the destination of the *active* link type counts: a stale value left
 * in another type's field (e.g. an old internal reference after switching to
 * "external") never satisfies the CTA.
 *
 * States:
 *  - absent:   no label and no destination (an untouched CTA, including the
 *              default `{ link: { linkType: 'internal' } }` the Studio creates);
 *  - partial:  a label without a destination, or a destination without a label;
 *  - complete: both.
 *
 * Imported by the Studio, the app and tests, so it uses no path aliases.
 */

export const LINK_TYPES = ['internal', 'page', 'external'] as const
export type LinkType = (typeof LINK_TYPES)[number]

/** Document types an internal link may reference (schemas/objects/link.ts `to`). */
export const INTERNAL_LINK_TYPES = ['product', 'collection', 'aboutPage', 'contactPage'] as const
export type InternalLinkType = (typeof INTERNAL_LINK_TYPES)[number]

/** Maximum CTA label length (Studio error, and a rendering condition). */
export const CTA_LABEL_MAX = 30
export type CtaState = 'absent' | 'partial' | 'complete'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

export function linkTypeOf(link: unknown): LinkType | null {
  return isRecord(link) && (LINK_TYPES as readonly unknown[]).includes(link.linkType) ? (link.linkType as LinkType) : null
}

/**
 * Whether an internal destination is complete. A raw reference (`_type:
 * 'reference'`, or any object carrying `_ref`) needs a nonblank string `_ref`;
 * anything else is read as a projection and needs a recognised document type.
 * `{ _type: 'reference' }` without `_ref` is therefore incomplete.
 */
export function internalTargetComplete(ref: unknown): boolean {
  if (!isRecord(ref)) return false
  if (ref._type === 'reference' || '_ref' in ref) return Boolean(text(ref._ref))
  return (INTERNAL_LINK_TYPES as readonly unknown[]).includes(ref._type)
}

/** Whether the link's active type has a destination (raw or projected shape). */
export function linkHasTarget(link: unknown): boolean {
  if (!isRecord(link)) return false
  switch (linkTypeOf(link)) {
    case 'internal':
      return internalTargetComplete(link.internalLink)
    case 'page':
      return Boolean(text(link.page))
    case 'external':
      return Boolean(text(link.href))
    default:
      return false
  }
}

export function ctaHasLabel(cta: unknown): boolean {
  return isRecord(cta) && Boolean(text(cta.label))
}

export function ctaState(cta: unknown): CtaState {
  if (!isRecord(cta)) return 'absent'
  const label = ctaHasLabel(cta)
  const target = linkHasTarget(cta.link)
  return label && target ? 'complete' : label || target ? 'partial' : 'absent'
}
