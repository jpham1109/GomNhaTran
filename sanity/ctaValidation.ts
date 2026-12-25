/**
 * Studio validation for the shared `cta` and `link` objects.
 *
 * - A CTA is optional as a whole: an untouched CTA (no label, no destination,
 *   including the default `{ linkType: 'internal' }`) is absent and valid.
 *   A partial CTA is an error naming exactly what is missing.
 * - Only the active link type's destination counts (lib/links/cta.ts).
 * - Links outside a CTA (navigation items) stay strict: the active type's
 *   destination is always required.
 * - Inactive legacy fields (sanity/validationPaths.ts) are never validated.
 * - A complete CTA whose destination the site will not link to yet gets a
 *   warning (lib/links/navigationPolicy.ts); rendering applies the policy.
 */

import { CTA_LABEL_MAX, ctaHasLabel, ctaState, linkHasTarget, linkTypeOf, type LinkType } from '../lib/links/cta'
import { getSafeHref } from '../lib/links/getSafeHref'
import { documentLinkPolicy, isFirstPartyUrl, sitePageLinkPolicy } from '../lib/links/navigationPolicy'
import { isInactiveLegacyPath, valueAtPath, type ValidationContextLike } from './validationPaths'

export { CTA_LABEL_MAX }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const CTA_MESSAGES = {
  missingLabel: 'Nhập nhãn cho nút, hoặc xóa đích đến để bỏ nút này.',
  labelTooLong: `Nhãn nút tối đa ${CTA_LABEL_MAX} ký tự.`,
  missingLinkType: 'Chọn loại đích đến cho nút, hoặc xóa nhãn để bỏ nút này.',
  missingInternal: 'Chọn một trang trong website.',
  missingPage: 'Chọn một trang cố định.',
  missingHref: 'Nhập địa chỉ liên kết (bắt đầu bằng https://).',
  unsafeHref: 'Địa chỉ này không an toàn nên sẽ không được hiển thị. Dùng địa chỉ đầy đủ bắt đầu bằng https://.',
  hiddenDestination: 'Trang đích hiện chưa được hiển thị trên website, nên nút này sẽ không xuất hiện cho đến khi trang được mở.',
  firstPartyUrl: 'Đây là địa chỉ của chính website: hãy chọn "Trang trong website" hoặc "Trang cố định" để liên kết luôn đúng.',
} as const

const MISSING_TARGET: Record<LinkType, string> = {
  internal: CTA_MESSAGES.missingInternal,
  page: CTA_MESSAGES.missingPage,
  external: CTA_MESSAGES.missingHref,
}

/** cta.label */
export function validateCtaLabel(label: unknown, context: ValidationContextLike): true | string {
  if (isInactiveLegacyPath(context)) return true
  if (typeof label === 'string' && label.trim().length > CTA_LABEL_MAX) return CTA_MESSAGES.labelTooLong
  return ctaState(context.parent) === 'partial' && !ctaHasLabel(context.parent) ? CTA_MESSAGES.missingLabel : true
}

/** cta.link: only a missing or unknown link type is reported here; missing destinations on the field itself. */
export function validateCtaLink(link: unknown, context: ValidationContextLike): true | string {
  if (isInactiveLegacyPath(context)) return true
  if (!ctaHasLabel(context.parent)) return true
  return linkTypeOf(link) ? true : CTA_MESSAGES.missingLinkType
}

/**
 * The destination field of the given link type (internalLink, page, href).
 * Inactive types are never required. Inside a CTA it is required only when the
 * CTA has a label; elsewhere (navigation) always.
 */
export function validateLinkTarget(kind: LinkType) {
  return (_value: unknown, context: ValidationContextLike): true | string => {
    if (isInactiveLegacyPath(context)) return true
    const link = context.parent
    if (linkTypeOf(link) !== kind) return true
    // The same check rendering applies (getSafeHref): an unsafe address is never shown.
    if (kind === 'external' && linkHasTarget(link) && isRecord(link) && getSafeHref(typeof link.href === 'string' ? link.href : null) === '#') {
      return CTA_MESSAGES.unsafeHref
    }
    if (linkHasTarget(link)) return true
    const path = context.path ?? []
    // path: [..., <link field>, <destination field>]; the link's owner is two up.
    const owner = valueAtPath(context.document, path.slice(0, -2))
    const insideCta = isRecord(owner) && owner._type === 'cta'
    if (insideCta && !ctaHasLabel(owner)) return true
    return MISSING_TARGET[kind]
  }
}

/**
 * link.linkType: required outside a CTA (navigation). Inside a CTA a missing
 * type is reported on the CTA's link field (validateCtaLink), only when the
 * CTA has a label.
 */
export function validateLinkType(linkType: unknown, context: ValidationContextLike): true | string {
  if (isInactiveLegacyPath(context)) return true
  const owner = valueAtPath(context.document, (context.path ?? []).slice(0, -2))
  if (isRecord(owner) && owner._type === 'cta') return true
  return linkTypeOf({ linkType }) ? true : 'Chọn loại đích đến.'
}

/** Looks up a referenced document's type (the Studio passes a client-backed lookup). */
export type TypeLookup = (id: string) => Promise<string | null>

/** Warning for a complete CTA whose destination the site does not link to yet. */
export async function ctaDestinationWarning(cta: unknown, lookupType: TypeLookup): Promise<true | string> {
  if (!isRecord(cta) || ctaState(cta) !== 'complete' || !isRecord(cta.link)) return true
  const link = cta.link
  switch (linkTypeOf(link)) {
    case 'internal': {
      const ref = isRecord(link.internalLink) ? link.internalLink._ref : null
      if (typeof ref !== 'string' || !ref.trim()) return true
      let type: string | null = null
      try {
        type = await lookupType(ref)
      } catch {
        return true
      }
      return documentLinkPolicy(type) === 'hidden' ? CTA_MESSAGES.hiddenDestination : true
    }
    case 'page':
      return sitePageLinkPolicy(link.page) === 'hidden' ? CTA_MESSAGES.hiddenDestination : true
    case 'external':
      return typeof link.href === 'string' && isFirstPartyUrl(link.href) ? CTA_MESSAGES.firstPartyUrl : true
    default:
      return true
  }
}

/** Studio adapter: `Rule.custom((cta, context) => ctaDestinationWarningInStudio(cta, context)).warning()`. */
export function ctaDestinationWarningInStudio(
  cta: unknown,
  context: ValidationContextLike & { getClient?: (options: { apiVersion: string }) => { fetch: (q: string, p: Record<string, unknown>) => Promise<unknown> } },
): Promise<true | string> | true {
  if (isInactiveLegacyPath(context) || !context.getClient) return true
  const client = context.getClient({ apiVersion: '2025-02-19' })
  return ctaDestinationWarning(cta, async (id) => {
    const base = id.replace(/^drafts\./, '')
    const type = await client.fetch('*[_id in [$id, $draft]][0]._type', { id: base, draft: `drafts.${base}` })
    return typeof type === 'string' ? type : null
  })
}
