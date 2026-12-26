/**
 * Which stores the site shows, in what order, and with which details.
 *
 * One policy for every consumer (the Contact page after the locations
 * cutover, the Homepage store list, later the Footer):
 *  - Eligible: published (the site client reads the published perspective),
 *    shown on the website, confirmed by the owner, with a valid slug, a name
 *    and a known kind. The query filters the same way; this module re-checks,
 *    because Studio validation is not an API-level boundary.
 *  - Order: stores with a valid `displayOrder` (a nonnegative integer, the
 *    same rule as the Studio) first, by that value; then stores whose value is
 *    missing or invalid (negative, fractional, non-numeric), which are not
 *    ordered by it. Ties are broken by `name`, then `_id` (code-unit
 *    comparison, like GROQ), so the order is total and independent of input
 *    order. No sentinel number is used, so no valid value can collide with
 *    "missing". If two stores share a slug, only the first in this order is
 *    shown.
 *  - Details: private locations never expose an address or directions; hours
 *    appear only for stores open to visitors with confirmed, complete hours.
 *  - Links: `storeHref()` links to a store's section only when that section is
 *    actually rendered (see `storeLinkTargets()` in lib/contact/locations.ts).
 *
 * Imported by the app and tests, so it uses no path aliases.
 */

import { publicSchedule, type OpeningHours, type PublicSchedule, type StoreNotice } from './openingHours'
import { isValidStoreSlug, storeAnchorId } from './storeIds'

export const STORE_KINDS = ['boutique', 'studio'] as const
export type StoreKind = (typeof STORE_KINDS)[number]

export const VISIT_STATUSES = ['open', 'appointment', 'temporarilyClosed', 'private'] as const
export type VisitStatus = (typeof VISIT_STATUSES)[number]

/** The Studio's `displayOrder` rule (sanity/storeValidation.ts): a nonnegative integer. */
export function isValidDisplayOrder(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0
}

/**
 * GROQ for the same order, used by STORES_QUERY (lib/sanity/queries.ts). The
 * site re-sorts with compareStores(); this keeps the query's own order
 * consistent. Invalid values share one group and are not compared by value.
 */
const VALID_DISPLAY_ORDER_GROQ = 'displayOrder >= 0 && round(displayOrder) == displayOrder'
export const STORE_ORDER_GROQ =
  `order(select(${VALID_DISPLAY_ORDER_GROQ} => 0, 1) asc, ` +
  `select(${VALID_DISPLAY_ORDER_GROQ} => displayOrder, 0) asc, name asc, _id asc)`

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

// Query results are not trusted to match StoreRecord (Studio validation is not
// an API boundary): non-string text and non-array notices are treated as absent.
const text = (value: unknown) => (typeof value === 'string' && value.trim()) || null

function compareText(a: unknown, b: unknown) {
  const x = typeof a === 'string' ? a : ''
  const y = typeof b === 'string' ? b : ''
  return x < y ? -1 : x > y ? 1 : 0
}

function compareDisplayOrder(a: unknown, b: unknown) {
  const aValid = isValidDisplayOrder(a)
  const bValid = isValidDisplayOrder(b)
  if (aValid && bValid) return a - b
  return aValid === bValid ? 0 : aValid ? -1 : 1
}

/** The single store ordering, shared by every consumer. */
export function compareStores(
  a: Pick<StoreRecord, '_id' | 'name' | 'displayOrder'>,
  b: Pick<StoreRecord, '_id' | 'name' | 'displayOrder'>,
): number {
  return compareDisplayOrder(a.displayOrder, b.displayOrder) || compareText(a.name, b.name) || compareText(a._id, b._id)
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
    notices: Array.isArray(record.notices) ? record.notices : [],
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
 * Where store links may point, built by `storeLinkTargets()`
 * (lib/contact/locations.ts) from the page availability policy, the locations
 * source and the stores the Contact page renders.
 */
export type StoreLinkTargets = {
  /** '/contact' when the Contact page may be linked to; otherwise null. */
  contactHref: string | null
  /** Anchor IDs of the store sections the Contact page actually renders. */
  renderedAnchors: ReadonlySet<string>
}

/**
 * A link for a store: its Contact page section when that section is rendered;
 * otherwise the Contact page itself when it is available (the agreed fallback);
 * otherwise null (no link). Never a dangling anchor or an unavailable page.
 */
export function storeHref(slug: unknown, targets: StoreLinkTargets): string | null {
  if (!targets.contactHref) return null
  if (isValidStoreSlug(slug as string | null | undefined)) {
    const anchor = storeAnchorId(slug as string)
    if (targets.renderedAnchors.has(anchor)) return `${targets.contactHref}#${anchor}`
  }
  return targets.contactHref
}
