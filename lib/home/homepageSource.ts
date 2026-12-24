/**
 * Which source the Homepage route (`/`) renders, as an explicit, reviewed
 * switch (the same principle as lib/contact/contentSources.ts):
 *
 *  - 'fallback': the built-in fallback page. The `homePage` document is not
 *    read at all, by the page or its metadata, so publishing it (even by
 *    accident) changes nothing on the site.
 *  - 'homePage': the CMS Homepage. Switched in the reviewed PR 5 cutover,
 *    together with the new rendering; the current legacy rendering still
 *    reads merchandise fields and the story CTA, which are hidden in the
 *    Studio but not a runtime safeguard.
 *
 * Imported by the app and tests, so it uses no path aliases.
 */

export type HomepageSource = 'fallback' | 'homePage'

export const HOMEPAGE_SOURCE: HomepageSource = 'fallback'

/** Loads the Homepage document only when the source is the CMS; otherwise null. */
export async function loadHomepage<T>(source: HomepageSource, load: () => Promise<T | null>): Promise<T | null> {
  return source === 'homePage' ? load() : null
}
