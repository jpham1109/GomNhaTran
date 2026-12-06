/**
 * Fixed site destinations an editor can link to without a document reference
 * (link type "Site page"). Unlike internal links, these resolve without any
 * Sanity document existing, so /collections is linkable before the
 * collectionsPage singleton is published.
 *
 * Single source of truth for the Studio option list (schemas/objects/link.ts),
 * the SanitySitePage type (lib/sanity/types.ts) and resolveLink().
 * Home and other static routes are added here in the CMS milestone.
 */
export const SITE_PAGES = {
  collections: { title: 'Collections index', href: '/collections' },
} as const satisfies Record<string, { title: string; href: string }>
