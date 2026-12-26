/**
 * Which source the Homepage route (`/`) renders, as an explicit, reviewed
 * switch (the same principle as lib/contact/contentSources.ts):
 *
 *  - 'fallback': the built-in fallback page. The `homePage` document is not
 *    read at all, by the page or its metadata, so publishing it (even by
 *    accident) changes nothing on the site.
 *  - 'homePage' (current, since the PR 5 cutover): the CMS Homepage, rendered
 *    by section state (lib/home/homepage.ts): the published document when its
 *    hero is complete, otherwise still the fallback. Only the published
 *    perspective is read (no token, no drafts), and the query never projects
 *    the legacy merchandise sections or the story CTA. Publishing a Homepage
 *    with a complete hero therefore changes the live site (after the usual
 *    revalidation and CDN delay); until one is published, `/` keeps the
 *    fallback. Returning to 'fallback' is a reviewed code change.
 *
 * Independent of the Contact switches (lib/contact/contentSources.ts): with
 * 'homePage', the store list reads Store documents even while Contact still
 * shows its embedded locations; LOCATIONS_SOURCE only decides where rows link.
 *
 * Imported by the app and tests, so it uses no path aliases.
 */

export type HomepageSource = 'fallback' | 'homePage'

export const HOMEPAGE_SOURCE: HomepageSource = 'homePage'

/** Loads the Homepage document only when the source is the CMS; otherwise null. */
export async function loadHomepage<T>(source: HomepageSource, load: () => Promise<T | null>): Promise<T | null> {
  return source === 'homePage' ? load() : null
}
