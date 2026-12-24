/**
 * Which stores the site shows, in what order, and with which details.
 *
 * One policy for every consumer (Contact now; Homepage and Footer later):
 *  - Eligible: published (the site client reads the published perspective),
 *    shown on the website, confirmed by the owner, with a valid slug, a name
 *    and a known kind. The query filters the same way; this module re-checks,
 *    because Studio validation is not an API-level boundary.
 *  - Order: `displayOrder` ascending (a missing or invalid value sorts last),
 *    then `name`, then `_id` (code-unit comparison, like GROQ), so the order is
 *    total and deterministic. If two stores share a slug, only the first in
 *    this order is shown.
 *  - Details: private locations never expose an address or directions; hours
 *    appear only for stores open to visitors with confirmed, complete hours.
 *
 * Imported by the app and tests, so it uses no path aliases.
 */

import { publicSchedule, type OpeningHours, type PublicSchedule, type StoreNotice } from './openingHours'
import { isValidStoreSlug, storeAnchorId } from './storeIds'

export const STORE_KINDS = ['boutique', 'studio'] as const
export type StoreKind = (typeof STORE_KINDS)[number]

export const VISIT_STATUSES = ['open', 'appointment', 'temporarilyClosed', 'private'] as const
export type VisitStatus = (typeof VISIT_STATUSES)[number]

/** Sort position for a missing or invalid `displayOrder` (also used in GROQ). */
export const MISSING_DISPLAY_ORDER = 2147483647

type Image = { url: string | null; alt: string | null; caption: string | null }

/** A store as returned by STORES_QUERY (lib/sanity/queries.ts). */
export type StoreRecord = {
  _id: string
  name: string | null
  slug: string | null
  kind: string | null
  areaLabel: string | null
  address: string | null
  description: string | null
  image: Image | null
  phone: string | null
  directionsUrl: string | null
  visitStatus: string | null
  visitingNote: string | null
  openingHours: OpeningHours | null
  notices: StoreNotice[] | null
  websiteVisible: boolean | null
  ownerConfirmed: boolean | null
  displayOrder: number | null
}

/** A store ready to render. */
export type PublicStore = {
  id: string
  slug: string
  anchorId: string
  name: string
  kind: StoreKind
  areaLabel: string | null
  /** Null for private locations, whatever the document contains. */
  address: string | null
  description: string | null
  image: Image | null
  phone: string | null
  /** https only; null for private locations. */
  directionsUrl: string | null
  visitStatus: VisitStatus
  visitingNote: string | null
  /** Null unless the store is open to visitors and its hours are confirmed and complete. */
  schedule: PublicSchedule | null
  /** All valid notices; filter by date at render time (lib/stores/openingHours.ts). */
  notices: StoreNotice[]
}

const text = (value: string | null | undefined) => value?.trim() || null

function orderKey(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? value : MISSING_DISPLAY_ORDER
}

function compareText(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0
}

/** The single store ordering, shared by every consumer. */
export function compareStores(
  a: Pick<StoreRecord, '_id' | 'name' | 'displayOrder'>,
  b: Pick<StoreRecord, '_id' | 'name' | 'displayOrder'>,
): number {
  return (
    orderKey(a.displayOrder) - orderKey(b.displayOrder) ||
    compareText(a.name ?? '', b.name ?? '') ||
    compareText(a._id, b._id)
  )
}

export function isStoreEligible(record: StoreRecord): boolean {
  return (
    record.websiteVisible === true &&
    record.ownerConfirmed === true &&
    isValidStoreSlug(record.slug) &&
    Boolean(text(record.name)) &&
    (STORE_KINDS as readonly string[]).includes(record.kind ?? '')
  )
}

export function toPublicStore(record: StoreRecord): PublicStore {
  const visitStatus = (VISIT_STATUSES as readonly string[]).includes(record.visitStatus ?? '')
    ? (record.visitStatus as VisitStatus)
    : 'private'
  const isPrivate = visitStatus === 'private'
  const directionsUrl = text(record.directionsUrl)
  return {
    id: record._id,
    slug: record.slug!,
    anchorId: storeAnchorId(record.slug!),
    name: text(record.name)!,
    kind: record.kind as StoreKind,
    areaLabel: text(record.areaLabel),
    address: isPrivate ? null : text(record.address),
    description: text(record.description),
    image: record.image?.url ? record.image : null,
    phone: text(record.phone),
    directionsUrl: !isPrivate && directionsUrl?.startsWith('https://') ? directionsUrl : null,
    visitStatus,
    visitingNote: text(record.visitingNote),
    schedule: visitStatus === 'open' ? publicSchedule(record.openingHours) : null,
    notices: record.notices ?? [],
  }
}

/** Eligible stores in display order, one per slug. */
export function selectPublicStores(records: StoreRecord[] | null | undefined): PublicStore[] {
  const seen = new Set<string>()
  return [...(records ?? [])]
    .filter(isStoreEligible)
    .sort(compareStores)
    .filter((record) => (seen.has(record.slug!) ? false : (seen.add(record.slug!), true)))
    .map(toPublicStore)
}

/**
 * A link to a store's section on the Contact page, only when that section is
 * actually rendered there; otherwise null (link to /contact or nothing).
 */
export function storeHref(store: Pick<PublicStore, 'slug'>, options: { contactPageRendersStores: boolean }): string | null {
  return options.contactPageRendersStores && isValidStoreSlug(store.slug) ? `/contact#${storeAnchorId(store.slug)}` : null
}
