/**
 * Which destinations site navigation may show.
 *
 * Applied to both the CMS navigation document and the Navbar's fallback, so an
 * editor cannot surface a page the site isn't ready to show, and the fallback
 * never links to a page that 404s. Page availability (is a required document
 * published?) is checked separately from the product decision to keep a
 * finished page out of navigation; both live here so there is one place to
 * change when a page launches.
 *
 * Policies:
 *   'always'        — the route always renders (it has its own fallback).
 *   'whenPublished' — the route calls notFound() until its document is published.
 *   'hidden'        — kept out of navigation by product decision; direct routes
 *                     are unaffected.
 *
 * Navigation content comes from the CMS, so every input is treated as
 * possibly malformed: only recognised link types and document types reach
 * their resolution logic; anything else is left out.
 */

import { CTA_LABEL_MAX, ctaState } from './cta'
import type {
  PageAvailability,
  SanityCta,
  SanityInternalRef,
  SanityLink,
  SanityNavItem,
  SanitySitePage,
} from '@/lib/sanity/types'
import { getSafeHref } from './getSafeHref'
import { resolveLink } from './resolveLink'

export type LinkPolicy = 'always' | 'whenPublished' | 'hidden'
type Policy = LinkPolicy

// Decisions of 2026-12-10 (docs/project/roadmap.md):
//  - Our Story is not part of the digital business card launch; its future
//    canonical route is /our-story. Hidden until that page ships.
//  - Collections and products stay out of navigation until there is
//    meaningful merchandise content.
const DOCUMENT_POLICY: Record<SanityInternalRef['_type'], Policy> = {
  contactPage: 'whenPublished',
  aboutPage: 'hidden',
  collection: 'hidden',
  product: 'hidden',
}

const SITE_PAGE_POLICY: Record<SanitySitePage, Policy> = {
  collections: 'hidden',
}

/**
 * GNT's own hosts (the apex and any subdomain, e.g. www or staging). An
 * External URL pointing here could reach a hidden or unavailable route without
 * passing the policy above, so navigation never shows one: site pages must use
 * the Internal page or Site page link types. Add a host when the site gains
 * another domain.
 */
const FIRST_PARTY_HOSTS = ['gomnhatran.com']

export function isFirstPartyUrl(href: string) {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return false
  }
  const { protocol, hostname } = url
  if (protocol !== 'http:' && protocol !== 'https:') return false
  return FIRST_PARTY_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
}

/**
 * The link policy for a document type or site page, or null when unknown.
 * Read by Studio CTA guidance (sanity/ctaValidation.ts) so editors are told
 * when a destination is one the site will not link to yet.
 */
export function documentLinkPolicy(type: unknown): LinkPolicy | null {
  return typeof type === 'string' && Object.hasOwn(DOCUMENT_POLICY, type)
    ? DOCUMENT_POLICY[type as SanityInternalRef['_type']]
    : null
}

export function sitePageLinkPolicy(page: unknown): LinkPolicy | null {
  return typeof page === 'string' && Object.hasOwn(SITE_PAGE_POLICY, page) ? SITE_PAGE_POLICY[page as SanitySitePage] : null
}

function allowed(policy: Policy, published: boolean) {
  return policy === 'always' || (policy === 'whenPublished' && published)
}

function isPublished(type: SanityInternalRef['_type'], availability: PageAvailability | null | undefined) {
  return type === 'contactPage' || type === 'aboutPage' ? availability?.[type] === true : true
}

/**
 * Whether site links may point to a document's page: the same policy and
 * availability check navigation uses. Also used for store links
 * (lib/contact/locations.ts), so every link to /contact follows one rule.
 */
export function mayLinkToPage(type: SanityInternalRef['_type'], availability: PageAvailability | null | undefined): boolean {
  return Object.hasOwn(DOCUMENT_POLICY, type) && allowed(DOCUMENT_POLICY[type], isPublished(type, availability))
}

/** True when a navigation link leads somewhere the site is ready to show. */
export function isNavigable(
  link: SanityLink | null | undefined,
  availability: PageAvailability,
): boolean {
  if (!link || typeof link !== 'object') return false

  switch (link.linkType) {
    case 'external': {
      const href = getSafeHref(link.href)
      return href !== '#' && !isFirstPartyUrl(href)
    }

    case 'page':
      // SITE_PAGE_POLICY has exactly one entry per SITE_PAGES key (enforced by its type).
      if (!link.page || !Object.hasOwn(SITE_PAGE_POLICY, link.page)) return false
      return allowed(SITE_PAGE_POLICY[link.page], true)

    case 'internal': {
      // A reference to an unpublished document dereferences to null.
      const ref = link.internalLink
      if (!ref || typeof ref !== 'object' || !Object.hasOwn(DOCUMENT_POLICY, ref._type)) return false
      if (resolveLink(link).href === '#') return false
      return mayLinkToPage(ref._type, availability)
    }

    default:
      return false
  }
}

/** Navigation items with a label and a navigable link; malformed entries are dropped. */
export function navigableItems(
  items: ReadonlyArray<SanityNavItem | null | undefined> | null | undefined,
  availability: PageAvailability,
): SanityNavItem[] {
  if (!Array.isArray(items)) return []
  return items.filter(
    (item): item is SanityNavItem =>
      !!item &&
      typeof item.label === 'string' &&
      item.label.trim() !== '' &&
      isNavigable(item.link, availability),
  )
}

/**
 * The CTA to render, or null: a complete CTA (lib/links/cta.ts) whose label
 * fits CTA_LABEL_MAX and whose link passes the same check as navigation
 * (isNavigable: URL safety, first-party URLs, link policy, publication).
 *
 * This decides only whether the *button* renders. It never decides whether
 * the section holding it renders: a section that is otherwise complete is
 * shown without its button (lib/home/sections.ts). Expects GROQ-projected
 * data; a raw Studio reference is never navigable.
 */
export function renderableCta(cta: unknown, availability: PageAvailability | null | undefined): SanityCta | null {
  if (!cta || typeof cta !== 'object' || ctaState(cta) !== 'complete') return null
  const { label, link } = cta as SanityCta
  if (label.trim().length > CTA_LABEL_MAX || !availability) return null
  return isNavigable(link, availability) ? { label: label.trim(), link } : null
}
