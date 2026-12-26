/**
 * GROQ query definitions and typed fetch functions for the data layer.
 *
 * Conventions:
 *  - *_QUERY constants export the raw GROQ string (useful for testing / Sanity Vision)
 *  - Companion async functions wrap sanityFetch with correct return types and cache tags
 *  - GROQ fragments (*_FIELDS) are reusable projections, not exported (internal only)
 *
 * Image resolution:
 *  - All imageWithAlt fields are projected to { url, alt, caption }
 *  - `url` is the raw Sanity CDN URL — see NOTE in types.ts re: hotspot/crop
 *
 * Singleton queries select the canonical document ID (lib/sanity/singletons.ts),
 * never "the first document of the type", so a duplicate or legacy document can
 * never stand in for an unpublished singleton. They return null until the
 * canonical document is published; all consumer code must handle null.
 */

import { cache } from 'react'
import { sanityFetch } from './client'
import { SINGLETON_IDS } from './singletons'
import { STORE_ORDER_GROQ, selectPublicStores, type PublicStore, type StoreRecord } from '../stores/stores'

// All fetch functions are wrapped with React cache() for per-request deduplication.
// This is safe for published content. If you add draft/preview fetches, do NOT
// wrap them with cache() — or include the preview token/mode as a parameter so
// each mode caches separately.
import type {
  SanitySiteSettings,
  SanityNavigation,
  SanityHomePage,
  SanityProduct,
  SanityCollection,
  SanityCollectionPreview,
  SanityCollectionsPage,
  SanityAboutPage,
  SanityContactPage,
  SanityContactFormConfig,
  PageAvailability,
} from './types'

// ── Reusable GROQ fragments ────────────────────────────────────────────────
//
// These are template literal snippets used inside larger queries.
// They are NOT exported — queries are the public API.

/** Resolves an imageWithAlt object to { url, alt, caption }. */
const IMAGE_FIELDS = `
  "url": asset.asset->url,
  alt,
  caption
`

/**
 * Resolves a collection's coverImage, or null when no asset is attached.
 * coverImage is required in the schema, but drafts, imports and deleted
 * assets can still leave it empty — every consumer renders a placeholder.
 */
const COLLECTION_COVER = `
  "coverImage": select(
    defined(coverImage.asset.asset) => coverImage {
      ${IMAGE_FIELDS}
    },
    null
  )
`

/** Resolves a seo object including its ogImage. */
const SEO_FIELDS = `
  metaTitle,
  metaDescription,
  "ogImage": ogImage {
    ${IMAGE_FIELDS}
  }
`

/**
 * Resolves a link object.
 * internalLink is dereferenced to { _type, slug } so resolveLink() can map it to a route.
 * page is the fixed site-page key for linkType 'page' (see lib/links/sitePages.ts).
 * slug.current is unwrapped to a plain string. Null for singleton pages without a slug.
 */
const LINK_FIELDS = `
  linkType,
  page,
  "internalLink": internalLink-> {
    _type,
    "slug": slug.current
  },
  href
`

/** Resolves a cta object including its link. */
const CTA_FIELDS = `
  label,
  "link": link {
    ${LINK_FIELDS}
  }
`

// ── Site Settings ──────────────────────────────────────────────────────────

export const SITE_SETTINGS_QUERY = `
  *[_id == "${SINGLETON_IDS.siteSettings}" && _type == "siteSettings"][0] {
    siteTitle,
    "logo": logo {
      ${IMAGE_FIELDS}
    },
    "defaultSeo": defaultSeo {
      ${SEO_FIELDS}
    },
    "businessContact": businessContact {
      publicEmail,
      phone
    },
    "socialLinks": socialLinks {
      instagram,
      facebook,
      zalo,
      pinterest
    },
    footerTagline
  }
`

export const getSiteSettings = cache(async function getSiteSettings(): Promise<SanitySiteSettings | null> {
  return sanityFetch<SanitySiteSettings | null>({
    query: SITE_SETTINGS_QUERY,
    tags: ['siteSettings'],
  })
})

// ── Navigation ─────────────────────────────────────────────────────────────

export const NAVIGATION_QUERY = `
  *[_id == "${SINGLETON_IDS.navigation}" && _type == "navigation"][0] {
    "mainNav": mainNav[] {
      _key,
      label,
      "link": link {
        ${LINK_FIELDS}
      }
    }
  }
`

export const getNavigation = cache(async function getNavigation(): Promise<SanityNavigation | null> {
  return sanityFetch<SanityNavigation | null>({
    query: NAVIGATION_QUERY,
    tags: ['navigation'],
  })
})

// ── Page Availability ──────────────────────────────────────────────────────
//
// Whether the singleton pages whose routes call notFound() are published.
// Used by navigation (lib/links/navigationPolicy.ts) so no link leads to a 404.

export const PAGE_AVAILABILITY_QUERY = `{
  "contactPage": defined(*[_id == "${SINGLETON_IDS.contactPage}" && _type == "contactPage"][0]._id),
  "aboutPage": defined(*[_id == "${SINGLETON_IDS.aboutPage}" && _type == "aboutPage"][0]._id)
}`

export const getPageAvailability = cache(async function getPageAvailability(): Promise<PageAvailability> {
  return sanityFetch<PageAvailability>({
    query: PAGE_AVAILABILITY_QUERY,
    tags: ['contactPage', 'aboutPage'],
  })
})

// ── Home Page ──────────────────────────────────────────────────────────────
//
// Exactly what the Homepage renders (lib/home/homepage.ts), nothing more. Not
// projected, so they can never render: the legacy featured collections and
// products (merchandise is deferred) and the story teaser's legacy CTA. Their
// schema fields and stored values are kept (schemas/documents/homePage.ts).
// Store details are not part of the document: they come from getStores().

export const HOME_PAGE_QUERY = `
  *[_id == "${SINGLETON_IDS.homePage}" && _type == "homePage"][0] {
    "hero": hero {
      eyebrow,
      headline,
      subheadline,
      "image": image {
        ${IMAGE_FIELDS}
      },
      "cta": cta {
        ${CTA_FIELDS}
      }
    },
    "aboutTeaser": aboutTeaser {
      eyebrow,
      headline,
      body,
      "image": image {
        ${IMAGE_FIELDS}
      },
      "detailImage": detailImage {
        ${IMAGE_FIELDS}
      }
    },
    "craftProcess": craftProcess {
      eyebrow,
      title,
      intro,
      "stages": stages[] {
        _key,
        title,
        body,
        "image": image {
          ${IMAGE_FIELDS}
        }
      }
    },
    "brandStatement": brandStatement {
      quote,
      attribution
    },
    "storesSection": storesSection {
      eyebrow,
      title,
      intro,
      "image": image {
        ${IMAGE_FIELDS}
      }
    },
    "seo": seo {
      ${SEO_FIELDS}
    }
  }
`

export const getHomePage = cache(async function getHomePage(): Promise<SanityHomePage | null> {
  return sanityFetch<SanityHomePage | null>({
    query: HOME_PAGE_QUERY,
    tags: ['homePage'],
  })
})

// ── Product by Slug ────────────────────────────────────────────────────────

export const PRODUCT_BY_SLUG_QUERY = `
  *[_type == "product" && slug.current == $slug][0] {
    title,
    "slug": slug.current,
    "collection": collection-> {
      title,
      "slug": slug.current
    },
    description,
    materials,
    careInstructions,
    "dimensions": dimensions {
      height,
      width,
      depth,
      weight,
      unit
    },
    "images": images[] {
      ${IMAGE_FIELDS}
    },
    "pricing": pricing {
      price,
      compareAtPrice,
      currency
    },
    inStock,
    "seo": seo {
      ${SEO_FIELDS}
    }
  }
`

export const getProductBySlug = cache(async function getProductBySlug(slug: string): Promise<SanityProduct | null> {
  return sanityFetch<SanityProduct | null>({
    query: PRODUCT_BY_SLUG_QUERY,
    params: { slug },
    tags: ['product'],
  })
})

// ── Collection by Slug ─────────────────────────────────────────────────────
//
// Products in a collection are fetched via reverse reference query rather than
// a stored array, keeping the collection document lean.
// Ordered by _createdAt descending (newest first). Adjust as needed.

export const COLLECTION_BY_SLUG_QUERY = `
  *[_type == "collection" && slug.current == $slug][0] {
    title,
    "slug": slug.current,
    description,
    ${COLLECTION_COVER},
    "products": *[_type == "product" && references(^._id)] | order(_createdAt desc) {
      title,
      "slug": slug.current,
      "image": images[0] {
        ${IMAGE_FIELDS}
      },
      "pricing": pricing {
        price,
        compareAtPrice,
        currency
      },
      inStock
    },
    "seo": seo {
      ${SEO_FIELDS}
    }
  }
`

export const getCollectionBySlug = cache(async function getCollectionBySlug(slug: string): Promise<SanityCollection | null> {
  return sanityFetch<SanityCollection | null>({
    query: COLLECTION_BY_SLUG_QUERY,
    params: { slug },
    tags: ['collection'],
  })
})

// ── Collections Index ──────────────────────────────────────────────────────
//
// All published collections, oldest first, so new collections append to the
// end of the gallery.

export const COLLECTIONS_INDEX_QUERY = `
  *[_type == "collection" && defined(slug.current)] | order(_createdAt asc) {
    title,
    "slug": slug.current,
    description,
    ${COLLECTION_COVER}
  }
`

export const getCollections = cache(async function getCollections(): Promise<SanityCollectionPreview[]> {
  return sanityFetch<SanityCollectionPreview[]>({
    query: COLLECTIONS_INDEX_QUERY,
    tags: ['collection'],
  })
})

export const COLLECTIONS_PAGE_QUERY = `
  *[_id == "${SINGLETON_IDS.collectionsPage}" && _type == "collectionsPage"][0] {
    eyebrow,
    title,
    intro,
    emptyMessage,
    "emptyCta": emptyCta {
      ${CTA_FIELDS}
    },
    "seo": seo {
      ${SEO_FIELDS}
    }
  }
`

export const getCollectionsPage = cache(async function getCollectionsPage(): Promise<SanityCollectionsPage | null> {
  return sanityFetch<SanityCollectionsPage | null>({
    query: COLLECTIONS_PAGE_QUERY,
    tags: ['collectionsPage'],
  })
})

// ── About Page ─────────────────────────────────────────────────────────────

const STORY_SECTION_FIELDS = `
  headline,
  "body": body[] {
    _type,
    _key,
    style,
    listItem,
    level,
    children[] {
      _type,
      _key,
      text,
      marks
    },
    markDefs[] {
      _type,
      _key,
      linkType,
      "internalLink": internalLink-> {
        _type,
        "slug": slug.current
      },
      href
    }
  },
  "images": images[] {
    ${IMAGE_FIELDS}
  }
`

const PROCESS_SECTION_FIELDS = `
  headline,
  "steps": steps[] {
    _key,
    title,
    body
  }
`

export const ABOUT_PAGE_QUERY = `
  *[_id == "${SINGLETON_IDS.aboutPage}" && _type == "aboutPage"][0] {
    "hero": hero {
      headline,
      subheadline,
      "image": image {
        ${IMAGE_FIELDS}
      },
      "cta": cta {
        ${CTA_FIELDS}
      }
    },
    "story": story {
      ${STORY_SECTION_FIELDS}
    },
    "process": process {
      ${PROCESS_SECTION_FIELDS}
    },
    "seo": seo {
      ${SEO_FIELDS}
    }
  }
`

export const getAboutPage = cache(async function getAboutPage(): Promise<SanityAboutPage | null> {
  return sanityFetch<SanityAboutPage | null>({
    query: ABOUT_PAGE_QUERY,
    tags: ['aboutPage'],
  })
})

// ── Contact Page ───────────────────────────────────────────────────────────

export const CONTACT_PAGE_QUERY = `
  *[_id == "${SINGLETON_IDS.contactPage}" && _type == "contactPage"][0] {
    headline,
    subheadline,
    email,
    phone,
    instagramUrl,
    facebookUrl,
    "locations": locations[] {
      _key,
      label,
      address
    },
    formEnabled,
    "seo": seo {
      ${SEO_FIELDS}
    }
  }
`

export const getContactPage = cache(async function getContactPage(): Promise<SanityContactPage | null> {
  return sanityFetch<SanityContactPage | null>({
    query: CONTACT_PAGE_QUERY,
    tags: ['contactPage'],
  })
})

// ── Stores ─────────────────────────────────────────────────────────────────
//
// The only query for Store documents. Every consumer (Contact, the Homepage,
// later the Footer) uses getStores(), so eligibility and order never diverge
// (lib/stores/stores.ts). The filter and order are re-applied in code.

export const STORES_QUERY = `
  *[_type == "store" && websiteVisible == true && ownerConfirmed == true && defined(slug.current)]
    | ${STORE_ORDER_GROQ} {
    _id,
    name,
    "slug": slug.current,
    kind,
    areaLabel,
    address,
    description,
    "image": image {
      ${IMAGE_FIELDS}
    },
    phone,
    directionsUrl,
    visitStatus,
    visitingNote,
    openingHours,
    "notices": notices[] { _key, kind, message, startDate, endDate },
    websiteVisible,
    ownerConfirmed,
    displayOrder
  }
`

export const getStores = cache(async function getStores(): Promise<PublicStore[]> {
  const records = await sanityFetch<StoreRecord[] | null>({
    query: STORES_QUERY,
    tags: ['store'],
  })
  return selectPublicStores(records)
})

// ── Contact Form Config ─────────────────────────────────────────────────────
//
// Lightweight query used only by the inquiry form server action.
// Avoids fetching the full contact page on every form submission.

export const CONTACT_FORM_CONFIG_QUERY = `
  *[_id == "${SINGLETON_IDS.contactPage}" && _type == "contactPage"][0] {
    email,
    formEnabled
  }
`

export const getContactFormConfig = cache(async function getContactFormConfig(): Promise<SanityContactFormConfig | null> {
  return sanityFetch<SanityContactFormConfig | null>({
    query: CONTACT_FORM_CONFIG_QUERY,
    tags: ['contactPage'],
  })
})
