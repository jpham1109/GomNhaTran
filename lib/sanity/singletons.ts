/**
 * Singleton document registry: page types that exist exactly once.
 *
 * Each singleton lives at a fixed, canonical document ID equal to its type
 * name (published `contactPage`, draft `drafts.contactPage`). The Studio
 * structure opens these IDs, frontend queries read only these IDs, and the
 * migration script (scripts/sanity/migrate-singleton-ids.ts) copies legacy
 * random-ID documents to them.
 *
 * The Studio prevents editors from creating, duplicating or deleting
 * singletons, but that is not data-level uniqueness: the API, scripts and
 * imports can still create a second document of the same type. Queries stay
 * correct regardless because they select the canonical ID, never "the first
 * document of this type".
 *
 * Imported by the Studio, the app and CLI scripts, so it uses no path aliases.
 */

export const SINGLETON_TYPES = [
  'siteSettings',
  'navigation',
  'homePage',
  'collectionsPage',
  'aboutPage',
  'contactPage',
] as const

export type SingletonType = (typeof SINGLETON_TYPES)[number]

/** Canonical published document ID of each singleton. */
export const SINGLETON_IDS: { readonly [T in SingletonType]: T } = {
  siteSettings: 'siteSettings',
  navigation: 'navigation',
  homePage: 'homePage',
  collectionsPage: 'collectionsPage',
  aboutPage: 'aboutPage',
  contactPage: 'contactPage',
}

/**
 * Vietnamese titles shown for each singleton in the Studio: structure items,
 * the document pane and document previews (search, references, History).
 */
export const SINGLETON_TITLES: { readonly [T in SingletonType]: string } = {
  siteSettings: 'Cài đặt trang web',
  navigation: 'Điều hướng',
  homePage: 'Trang chủ',
  collectionsPage: 'Trang Bộ sưu tập',
  aboutPage: 'Câu chuyện của chúng tôi',
  contactPage: 'Trang Cửa hàng & Liên hệ',
}

export function isSingletonType(type: string | undefined): type is SingletonType {
  return (SINGLETON_TYPES as readonly string[]).includes(type ?? '')
}
