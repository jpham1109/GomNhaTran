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
 */

import type { PageAvailability, SanityInternalRef, SanityLink, SanitySitePage } from '@/lib/sanity/types'
import { SITE_PAGES } from './sitePages'
import { resolveLink } from './resolveLink'

type Policy = 'always' | 'whenPublished' | 'hidden'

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

function allowed(policy: Policy, published: boolean) {
  return policy === 'always' || (policy === 'whenPublished' && published)
}

function isPublished(type: SanityInternalRef['_type'], availability: PageAvailability) {
  return type === 'contactPage' || type === 'aboutPage' ? availability[type] : true
}

/** True when a navigation link leads somewhere the site is ready to show. */
export function isNavigable(link: SanityLink, availability: PageAvailability): boolean {
  if (link.linkType === 'external') return resolveLink(link).href !== '#'

  if (link.linkType === 'page') {
    if (!link.page || !Object.hasOwn(SITE_PAGES, link.page)) return false
    return allowed(SITE_PAGE_POLICY[link.page], true)
  }

  // Internal: a reference to an unpublished document dereferences to null.
  const ref = link.internalLink
  if (!ref || resolveLink(link).href === '#') return false
  const policy = DOCUMENT_POLICY[ref._type]
  return policy ? allowed(policy, isPublished(ref._type, availability)) : false
}
