/**
 * Search-engine indexing policy (SITE_INDEXING).
 *
 * Fail-closed: the site is indexable only when SITE_INDEXING is exactly
 * "true" (surrounding whitespace ignored). Unset, empty, "false", "1", "yes",
 * "TRUE" or any typo keeps the site noindex. Enable it only at public launch,
 * on the Production environment, and redeploy: the value is read at build
 * time for prerendered pages and robots.txt.
 *
 * The Studio (/studio and every descendant route) is always noindex,
 * regardless of SITE_INDEXING; so are /api responses (X-Robots-Tag).
 *
 * The same policy is also sent as an X-Robots-Tag response header
 * (robotsHeaders, used by next.config.ts), which covers responses that carry
 * no HTML meta tag: images, robots.txt itself, API routes and error pages.
 *
 * Imported by app/, next.config.ts and tests, so it uses no path aliases.
 */

import type { MetadataRoute, NextConfig } from 'next'

export const STUDIO_PATH = '/studio'

type Robots = { index: boolean; follow: boolean }

export const NOINDEX: Robots = { index: false, follow: false }

export function isSiteIndexingEnabled(value: string | undefined = process.env.SITE_INDEXING): boolean {
  return value?.trim() === 'true'
}

/** Page-level robots metadata for the public site (root layout). */
export function siteRobots(enabled = isSiteIndexingEnabled()): Robots {
  return enabled ? { index: true, follow: true } : NOINDEX
}

/** Robots metadata for /studio and all of its routes, whatever SITE_INDEXING says. */
export const STUDIO_ROBOTS: Robots = NOINDEX

/**
 * robots.txt. Disabled: disallow everything, so compliant crawlers fetch
 * nothing (pages also carry noindex for crawlers that ignore robots.txt).
 * Enabled: allow crawling, including /studio, deliberately: a crawler has to
 * fetch the Studio HTML to see its noindex tag, and a robots.txt block would
 * hide that tag and still let a linked Studio URL be listed.
 */
export function robotsTxt(enabled = isSiteIndexingEnabled()): MetadataRoute.Robots {
  return enabled
    ? { rules: { userAgent: '*', allow: '/' } }
    : { rules: { userAgent: '*', disallow: '/' } }
}

type HeaderRules = Awaited<ReturnType<NonNullable<NextConfig['headers']>>>

export const X_ROBOTS_TAG = 'X-Robots-Tag'
export const NOINDEX_HEADER_VALUE = 'noindex, nofollow'

/** Path prefixes that are never indexed, whatever SITE_INDEXING says. */
export const ALWAYS_NOINDEX_PATHS = [STUDIO_PATH, '/api'] as const

/**
 * next.config.ts `headers()`: X-Robots-Tag on every response while indexing is
 * disabled, and always on /studio, /api and everything below them
 * (`/studio/:path*` also matches `/studio` itself, not `/studios`). When
 * indexing is enabled, other responses send no X-Robots-Tag; public pages'
 * robots meta tag says `index, follow`.
 */
export function robotsHeaders(enabled = isSiteIndexingEnabled()): HeaderRules {
  const noindex = [{ key: X_ROBOTS_TAG, value: NOINDEX_HEADER_VALUE }]
  return [
    ...(enabled ? [] : [{ source: '/:path*', headers: noindex }]),
    ...ALWAYS_NOINDEX_PATHS.map((path) => ({ source: `${path}/:path*`, headers: noindex })),
  ]
}
