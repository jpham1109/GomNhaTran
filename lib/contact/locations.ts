/**
 * The locations shown on the Contact page, from exactly one source
 * (lib/contact/contentSources.ts). No fallback between sources.
 */

import { mayLinkToPage } from '../links/navigationPolicy'
import type { PageAvailability } from '../sanity/types'
import type { PublicStore, StoreLinkTargets } from '../stores/stores'
import type { LocationsSource } from './contentSources'

export type LegacyLocation = { _key: string; label: string; address: string }

export type ContactLocations =
  | { source: 'contactPage'; locations: LegacyLocation[] }
  | { source: 'stores'; stores: PublicStore[] }

export function resolveContactLocations(
  source: LocationsSource,
  { legacyLocations, stores }: { legacyLocations: LegacyLocation[] | null | undefined; stores: PublicStore[] },
): ContactLocations {
  return source === 'stores'
    ? { source: 'stores', stores }
    : { source: 'contactPage', locations: legacyLocations ?? [] }
}

/**
 * Where store links may point (use with storeHref() in lib/stores/stores.ts).
 *
 * A store section link (`/contact#store-<slug>`) requires all of:
 *  - the Contact page may be linked to: published, under the same page
 *    availability policy as navigation (getPageAvailability() and
 *    mayLinkToPage() in lib/links/navigationPolicy.ts);
 *  - the shared stores are the locations source (LOCATIONS_SOURCE);
 *  - the store is among those the Contact page renders: pass the stores from
 *    getStores(), the same eligible list the page uses.
 * Otherwise a store links to /contact when that page is available (the agreed
 * fallback), or nowhere.
 *
 * Consumers: the Contact page and the Homepage store rows (PR 5). Before the
 * locations cutover Homepage rows link to /contact; after it, to their
 * sections, with no Homepage change. The Footer is not connected yet.
 */
export function storeLinkTargets({
  source,
  availability,
  stores,
}: {
  source: LocationsSource
  availability: PageAvailability | null | undefined
  stores: ReadonlyArray<Pick<PublicStore, 'anchorId'>> | null | undefined
}): StoreLinkTargets {
  const contactAvailable = mayLinkToPage('contactPage', availability)
  const rendersStores = contactAvailable && source === 'stores' && Array.isArray(stores)
  return {
    contactHref: contactAvailable ? '/contact' : null,
    renderedAnchors: new Set(rendersStores ? stores.map((store) => store.anchorId) : []),
  }
}
