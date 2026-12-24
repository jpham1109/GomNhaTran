/**
 * The locations shown on the Contact page, from exactly one source
 * (lib/contact/contentSources.ts). No fallback between sources.
 */

import type { PublicStore } from '../stores/stores'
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

/** Store anchors (`#store-<slug>`) exist on /contact only when it renders stores. */
export function contactPageRendersStores(source: LocationsSource): boolean {
  return source === 'stores'
}
