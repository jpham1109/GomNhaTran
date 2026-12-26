/**
 * Explicit source switches for the transition from the Contact page's own
 * fields to shared, site-wide data (PR 3). They govern the Contact page only.
 *
 * The Homepage has its own switch, HOMEPAGE_SOURCE (lib/home/homepageSource.ts).
 * When it renders the CMS document, the Homepage store list reads Store
 * documents regardless of LOCATIONS_SOURCE, which then decides only where its
 * rows link (/contact before the locations cutover, the store's section after
 * it). In that transitional state the two pages may read different sources:
 * reconcile them before official Store content is published.
 *
 * Each switch is changed only by a reviewed code change (a "cutover"), never
 * by content: before cutover the site renders exactly what it rendered
 * before PR 3; after cutover it reads only the new source. There is no
 * fallback between sources, so clearing a field or hiding every store after
 * cutover never brings legacy values back.
 *
 * Cutover prerequisites are recorded in docs/project/architecture.md
 * ("Stores and business contact").
 */

/** Public email, phone and social links. */
export type BusinessContactSource = 'contactPage' | 'siteSettings'
export const BUSINESS_CONTACT_SOURCE: BusinessContactSource = 'contactPage'

/**
 * Locations on the Contact page. Before cutover: the Contact page's embedded
 * `locations`, rendered exactly as before. After cutover: only eligible Store
 * documents; none eligible means no locations are shown (the embedded
 * locations never reappear). Elsewhere it decides only whether store links
 * may point at Contact store sections (storeLinkTargets()).
 */
export type LocationsSource = 'contactPage' | 'stores'
export const LOCATIONS_SOURCE: LocationsSource = 'contactPage'
