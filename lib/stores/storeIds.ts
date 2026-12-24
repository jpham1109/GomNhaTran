/**
 * Stable public identifiers for Store documents.
 *
 * A store's slug (`slug.current`) is its public identifier: it never changes
 * once published, because other pages link to the store's section on the
 * Contact page at `/contact#store-<slug>`. The `store-` prefix keeps store
 * anchors from colliding with any other element ID on the page.
 *
 * Imported by the Studio, the app and tests, so it uses no path aliases.
 */

export const STORE_SLUG_MAX_LENGTH = 64
export const STORE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Vietnamese (or any) text → lowercase ASCII words joined by hyphens.
 * "Gốm Nhà Trần – Bát Tràng" → "gom-nha-tran-bat-trang"; "Đường" → "duong".
 */
export function normalizeStoreSlug(input: string | null | undefined): string {
  return (input ?? '')
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, STORE_SLUG_MAX_LENGTH)
    .replace(/-+$/, '')
}

export function isValidStoreSlug(slug: string | null | undefined): slug is string {
  return typeof slug === 'string' && slug.length <= STORE_SLUG_MAX_LENGTH && STORE_SLUG_PATTERN.test(slug)
}

/** The element ID of a store's section on the Contact page. */
export function storeAnchorId(slug: string): string {
  return `store-${slug}`
}
