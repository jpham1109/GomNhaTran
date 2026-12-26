/**
 * Homepage and Store content read for draft preview (PR 6).
 *
 * Reuses the site's own queries and policies, so a preview shows exactly what
 * publishing would show: HOME_PAGE_QUERY (same projection, same singleton
 * ID) and STORES_QUERY followed by selectPublicStores() (same eligibility,
 * privacy and order rules, one store per slug). Only the perspective differs:
 * the draft client reads `drafts`, where a draft replaces its published
 * document and draft-only documents appear under their published IDs.
 *
 * `fetch` is bound to the server-only draft client (lib/preview/server.ts);
 * every read is uncached. Nothing else (site settings, navigation, page
 * availability, the Contact page) is read through here: those stay published.
 *
 * Imported by server code and tests, so it uses no path aliases.
 */

import { HOME_PAGE_QUERY, STORES_QUERY } from '../sanity/queries'
import { selectPublicStores, type PublicStore, type StoreRecord } from '../stores/stores'
import type { SanityHomePage } from '../sanity/types'
import type { HomepageReader } from '../home/homepageSource'

export type DraftFetch = <T>(query: string, tag: string) => Promise<T>

export function draftHomepageReader(fetch: DraftFetch): HomepageReader<SanityHomePage, PublicStore> {
  return {
    page: () => fetch<SanityHomePage | null>(HOME_PAGE_QUERY, 'preview.homePage'),
    stores: async () => selectPublicStores(await fetch<StoreRecord[] | null>(STORES_QUERY, 'preview.stores')),
  }
}
