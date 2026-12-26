/**
 * Which source the Homepage route (`/`) renders, as an explicit, reviewed
 * switch (the same principle as lib/contact/contentSources.ts):
 *
 *  - 'fallback': the built-in fallback page. The `homePage` document is not
 *    read at all, by the page or its metadata, so publishing it (even by
 *    accident) changes nothing on the site.
 *  - 'homePage': the CMS Homepage, rendered by section state
 *    (lib/home/homepage.ts): the published document when its hero is
 *    complete, otherwise still the fallback. The query never projects the
 *    legacy merchandise sections or the story CTA. Switched in a separate,
 *    reviewed cutover commit after PR 5's rendering is verified.
 *
 * Independent of the Contact switches (lib/contact/contentSources.ts): with
 * 'homePage', the store list reads Store documents even while Contact still
 * shows its embedded locations; LOCATIONS_SOURCE only decides where rows link.
 *
 * Imported by the app and tests, so it uses no path aliases.
 */

export type HomepageSource = 'fallback' | 'homePage'

export const HOMEPAGE_SOURCE: HomepageSource = 'fallback'

/** Loads the Homepage document only when the source is the CMS; otherwise null. */
export async function loadHomepage<T>(source: HomepageSource, load: () => Promise<T | null>): Promise<T | null> {
  return source === 'homePage' ? load() : null
}
