/**
 * TypeScript types that match GROQ query OUTPUT shapes.
 *
 * These are NOT the raw Sanity document types from the schema.
 * They represent what the queries in queries.ts actually return after
 * projection — i.e., the data shape your React components receive.
 *
 * Key differences from schema types:
 *  - Images are resolved to { url, alt, caption } — no raw asset references
 *  - Slugs are unwrapped from { current: string } to plain strings
 *  - References are dereferenced inline (e.g. product.collection is an object, not a ref)
 *  - Portable Text blocks retain their raw shape for use with @portabletext/react
 */

import type { SITE_PAGES } from '@/lib/links/sitePages'

// ── Shared primitives ──────────────────────────────────────────────────────

/**
 * Resolved imageWithAlt. The raw asset reference and Sanity image wrapper
 * are collapsed into a flat object.
 *
 * NOTE: `url` is the full master asset URL. It does not carry hotspot/crop
 * metadata. For next/image with focal-point cropping, upgrade to also
 * returning `hotspot` and `crop` from the image object and use @sanity/image-url.
 */
export type SanityImage = {
  url: string
  alt: string
  caption: string | null
}

/**
 * The resolved internal reference inside a link.
 * `slug` is null for singleton pages (aboutPage, contactPage) that have no slug field.
 */
export type SanityInternalRef = {
  _type: 'product' | 'collection' | 'aboutPage' | 'contactPage'
  slug: string | null
}

/** Key of a fixed site destination (linkType 'page'), from lib/links/sitePages.ts. */
export type SanitySitePage = keyof typeof SITE_PAGES

/**
 * Resolved link object. Exactly one of internalLink / page / href is populated,
 * matching linkType. `page` is optional because Portable Text link marks
 * (richText.ts) don't offer the Site Page type and don't project it.
 */
export type SanityLink = {
  linkType: 'internal' | 'external' | 'page'
  internalLink: SanityInternalRef | null
  page?: SanitySitePage | null
  href: string | null
}

export type SanityCta = {
  label: string
  link: SanityLink
}

export type SanityNavItem = {
  _key: string
  label: string
  link: SanityLink
}

export type SanitySeo = {
  metaTitle: string | null
  metaDescription: string | null
  ogImage: SanityImage | null
}

export type SanityPricing = {
  price: number
  compareAtPrice: number | null
  currency: string
}

export type SanityProductDimensions = {
  height: number | null
  width: number | null
  depth: number | null
  weight: number | null
  unit: 'in' | 'cm'
}

// ── Portable Text ──────────────────────────────────────────────────────────
//
// Product descriptions use Portable Text with custom link annotations.
// Replace with `TypedObject` from `@portabletext/types` if you add that package.

type PortableTextSpan = {
  _type: 'span'
  _key: string
  text: string
  marks: string[]
}

// The specific mark shape we defined in richText.ts.
// Kept as a named type for use in @portabletext/react component value props.
export type PortableTextLinkMark = {
  _type: 'link'
  _key: string
  linkType: 'internal' | 'external'
  internalLink: SanityInternalRef | null
  href: string | null
}

// Base structural contract for any Portable Text mark definition.
// Matches @portabletext/types's PortableTextMarkDefinition:
//   _type and _key are guaranteed as string (not unknown), with room for
//   arbitrary additional fields from future annotation types.
type PortableTextMarkBase = { _type: string; _key: string; [key: string]: unknown }

export type SanityPortableTextBlock = {
  _type: 'block'
  _key: string
  style: 'normal' | 'h3' | 'h4'
  listItem?: 'bullet' | 'number'
  level?: number
  children: PortableTextSpan[]
  // PortableTextLinkMark is structurally a subtype of PortableTextMarkBase,
  // so this union is semantically PortableTextMarkBase[] — but the explicit
  // union documents the known shape and keeps it navigable by grep/IDE.
  // Prefer this over unknown[] (loses _type/_key access) or
  // Record<string,unknown>[] (same structural result but less readable).
  markDefs: Array<PortableTextLinkMark | PortableTextMarkBase>
}

// ── Section types ──────────────────────────────────────────────────────────

export type SanityHeroSection = {
  headline: string
  subheadline: string | null
  image: SanityImage
  cta: SanityCta | null
}

export type SanityTeaserSection = {
  headline: string
  body: string
  image: SanityImage | null
  cta: SanityCta | null
}

export type SanityFeaturedCollectionsSection = {
  headline: string
  collections: SanityCollectionCard[]
}

export type SanityFeaturedProductsSection = {
  headline: string
  products: SanityProductCard[]
}

// ── Card types (used in grids / lists) ────────────────────────────────────

/** Minimal product shape for listing cards — first image only. */
export type SanityProductCard = {
  title: string
  slug: string
  image: SanityImage | null
  pricing: SanityPricing
  inStock: boolean
}

/** Minimal collection shape for listing cards. coverImage is null when no asset is attached. */
export type SanityCollectionCard = {
  title: string
  slug: string
  description: string | null
  coverImage: SanityImage | null
}

/** Collection shape for the /collections index — same fields as a listing card. */
export type SanityCollectionPreview = SanityCollectionCard

// ── Full document types ────────────────────────────────────────────────────

export type SanitySiteSettings = {
  siteTitle: string
  logo: SanityImage | null
  defaultSeo: SanitySeo | null
  businessContact: {
    publicEmail: string | null
    phone: string | null
  } | null
  socialLinks: {
    instagram: string | null
    facebook: string | null
    zalo: string | null
    pinterest: string | null
  } | null
  footerTagline: string | null
}

export type SanityNavigation = {
  mainNav: SanityNavItem[]
}

/** Published state of singleton pages whose routes call notFound() without one. */
export type PageAvailability = {
  contactPage: boolean
  aboutPage: boolean
}

/** The pre-PR 5 Homepage projection (legacy rendering, replaced in PR 5). */
export type SanityLegacyHomePage = {
  hero: SanityHeroSection
  featuredCollections: SanityFeaturedCollectionsSection | null
  featuredProducts: SanityFeaturedProductsSection | null
  aboutTeaser: SanityTeaserSection | null
  seo: SanitySeo | null
}

// ── Homepage (HOME_PAGE_QUERY) ─────────────────────────────────────────────
//
// What the query returns, not what the Studio guarantees: a published
// Homepage may hold any subset of these fields (only the hero is required,
// and Studio validation is not an API boundary), so every field is nullable
// and an image may lack its upload. Whether a section renders is decided by
// lib/home/homepage.ts (resolveHomepage) from lib/home/sections.ts.

/** A projected image slot; `url` is null when no image was uploaded. */
export type SanityImageSlot = {
  url: string | null
  alt: string | null
  caption: string | null
}

export type SanityHomeHero = {
  eyebrow: string | null
  headline: string | null
  subheadline: string | null
  image: SanityImageSlot | null
  /** May be partial or point anywhere: only renderableCta() decides. */
  cta: SanityCta | null
}

/** The story teaser (`aboutTeaser`). Its legacy CTA is not projected. */
export type SanityHomeStory = {
  eyebrow: string | null
  headline: string | null
  body: string | null
  image: SanityImageSlot | null
  detailImage: SanityImageSlot | null
}

export type SanityHomeCraftStage = {
  _key: string
  title: string | null
  body: string | null
  image: SanityImageSlot | null
}

export type SanityHomeCraft = {
  eyebrow: string | null
  title: string | null
  intro: string | null
  stages: SanityHomeCraftStage[] | null
}

export type SanityHomeBrandStatement = {
  quote: string | null
  attribution: string | null
}

/** Section copy only: the stores themselves come from getStores(). */
export type SanityHomeStoresSection = {
  eyebrow: string | null
  title: string | null
  intro: string | null
  image: SanityImageSlot | null
}

export type SanityHomePage = {
  hero: SanityHomeHero | null
  aboutTeaser: SanityHomeStory | null
  craftProcess: SanityHomeCraft | null
  brandStatement: SanityHomeBrandStatement | null
  storesSection: SanityHomeStoresSection | null
  seo: SanitySeo | null
}

export type SanityProduct = {
  title: string
  slug: string
  collection: { title: string; slug: string } | null
  description: SanityPortableTextBlock[] | null
  materials: string[] | null
  careInstructions: string | null
  dimensions: SanityProductDimensions | null
  images: SanityImage[]
  pricing: SanityPricing
  inStock: boolean
  seo: SanitySeo | null
}

export type SanityCollection = {
  title: string
  slug: string
  description: string | null
  coverImage: SanityImage | null
  products: SanityProductCard[]
  seo: SanitySeo | null
}

// ── Section types (aboutPage) ──────────────────────────────────────────────

export type SanityProcessStep = {
  _key: string
  title: string
  body: string
}

export type SanityStorySection = {
  headline: string | null
  body: SanityPortableTextBlock[] | null
  images: SanityImage[]
}

export type SanityProcessSection = {
  headline: string | null
  steps: SanityProcessStep[]
}

// ── Full document types (aboutPage, contactPage) ───────────────────────────

export type SanityAboutPage = {
  hero: SanityHeroSection
  story: SanityStorySection | null
  process: SanityProcessSection | null
  seo: SanitySeo | null
}

export type SanityContactFormConfig = {
  email: string
  formEnabled: boolean
}

export type SanityContactLocation = {
  _key: string
  label: string
  address: string
}

export type SanityContactPage = {
  headline: string
  subheadline: string | null
  email: string
  phone: string
  instagramUrl: string | null
  facebookUrl: string | null
  locations: SanityContactLocation[]
  formEnabled: boolean
  seo: SanitySeo | null
}

export type SanityCollectionsPage = {
  eyebrow: string | null
  title: string | null
  intro: string | null
  emptyMessage: string | null
  emptyCta: SanityCta | null
  seo: SanitySeo | null
}
