/**
 * The Homepage view model: what `/` renders, decided once from the projected
 * Homepage document (HOME_PAGE_QUERY) and shared by the page and its metadata,
 * so the metadata always describes the content actually shown.
 *
 * Pure: no fetching, caching, authentication or draft-mode logic. The caller
 * loads the document (published today; a draft in PR 6 preview) and passes
 * it in with the page availability, the eligible stores (getStores()), the
 * locations source and today's date in Vietnam, so the same pipeline serves
 * both.
 *
 * Rules (docs/project/architecture.md → "Homepage rendering"):
 *  - Eligibility is lib/home/sections.ts alone: a section renders only when
 *    sectionState(...) is 'complete'. Nothing from Studio validation is
 *    re-implemented here.
 *  - The hero is required: no document, or a hero that is not complete,
 *    renders the built-in fallback page (`mode: 'fallback'`).
 *  - A CTA renders only through renderableCta() (lib/links/navigationPolicy.ts);
 *    when it fails, only the button is left out, never its section.
 *  - The stores section also needs at least one eligible store; store links
 *    come only from storeLinkTargets() and storeHref().
 *  - Values are normalized so nothing empty reaches the layout: blank or
 *    whitespace-only text becomes null, an image without an upload (or alt
 *    text) becomes null, and unstarted craft stages are dropped.
 *  - Legacy fields (featured merchandise, the story CTA) are neither projected
 *    nor read.
 *
 * Imported by the app and tests; runtime imports use no path aliases.
 */

import { isStageStarted, sectionState } from './sections'
import { renderableCta } from '../links/navigationPolicy'
import { storeLinkTargets } from '../contact/locations'
import { storeHref, type PublicStore, type StoreKind } from '../stores/stores'
import { STORE_KIND_LABELS, storeVisitSummary, type StoreVisitSummary } from '../stores/storePresentation'
import type { LocationsSource } from '../contact/contentSources'
import type { PageAvailability, SanityCta, SanityHomePage, SanityImage, SanitySeo } from '../sanity/types'

/** Fallback page copy (`mode: 'fallback'`), also its meta description. */
export const FALLBACK_INTRO = 'Handcrafted ceramics from our family studio in Bát Tràng.'

export type HomeHeroView = {
  eyebrow: string | null
  headline: string
  subheadline: string | null
  image: SanityImage
  cta: SanityCta | null
}

export type HomeStoryView = {
  eyebrow: string | null
  headline: string
  /** The body split on blank lines. */
  paragraphs: string[]
  image: SanityImage
  detailImage: SanityImage | null
}

export type HomeCraftStageView = { key: string; title: string; body: string | null; image: SanityImage | null }

export type HomeCraftView = {
  eyebrow: string | null
  title: string
  intro: string | null
  stages: HomeCraftStageView[]
  /** Image frames for every stage when at least one stage has an image; otherwise text-only cards. */
  stageImages: boolean
}

export type HomeStatementView = { quote: string; attribution: string | null }

export type HomeStoreRowView = {
  id: string
  /**
   * The store's public anchor ID (PublicStore.anchorId, `store-<slug>`): from a
   * validated slug and unique per row, because selectPublicStores() keeps one
   * store per slug. Used for element IDs, never to build links.
   */
  anchorId: string
  name: string
  /** The address, or the area label for private locations (which never expose an address). */
  place: string | null
  /** From storeHref(): '/contact', '/contact#store-…' or null (no link). */
  href: string | null
  visit: StoreVisitSummary
}

export type HomeStoreGroupView = { kind: StoreKind; label: string; stores: HomeStoreRowView[] }

export type HomeStoresView = {
  eyebrow: string | null
  title: string
  intro: string | null
  image: SanityImage | null
  groups: HomeStoreGroupView[]
  /** "Visit our stores": the Contact page when it may be linked to; otherwise no button. */
  ctaHref: string | null
}

export type HomepageView =
  | { mode: 'fallback' }
  | {
      mode: 'cms'
      hero: HomeHeroView
      story: HomeStoryView | null
      craft: HomeCraftView | null
      statement: HomeStatementView | null
      stores: HomeStoresView | null
      seo: SanitySeo | null
    }

export type HomepageContext = {
  availability: PageAvailability | null | undefined
  /** Eligible stores in display order: getStores(). */
  stores: readonly PublicStore[]
  /** LOCATIONS_SOURCE (lib/contact/contentSources.ts). */
  locationsSource: LocationsSource
  /** Today in Vietnam ("YYYY-MM-DD"): vietnamDate(). */
  today: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Trimmed text, or null when missing, blank or not a string. */
export function cleanText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** A renderable image (an upload and alt text), or null. */
export function cleanImage(value: unknown): SanityImage | null {
  if (!isRecord(value)) return null
  const url = cleanText(value.url)
  const alt = cleanText(value.alt)
  return url && alt ? { url, alt, caption: cleanText(value.caption) } : null
}

const complete = (kind: Parameters<typeof sectionState>[0], value: unknown): value is Record<string, unknown> =>
  isRecord(value) && sectionState(kind, value).status === 'complete'

/** Paragraphs separated by blank lines; single line breaks stay inside a paragraph. */
export function paragraphs(value: unknown): string[] {
  return (cleanText(value) ?? '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

// Quotation marks are added by the page; any the editor typed at either end
// are removed so the quote is never doubled.
const QUOTE_MARKS = /^["'“”„‟«»‘’‚‛\s]+|["'“”„‟«»‘’‚‛\s]+$/g

export function stripQuoteMarks(value: unknown): string | null {
  return cleanText(cleanText(value)?.replace(QUOTE_MARKS, ''))
}

function resolveStores(section: Record<string, unknown>, context: HomepageContext): HomeStoresView | null {
  const stores = Array.isArray(context.stores) ? context.stores : []
  if (stores.length === 0) return null
  const targets = storeLinkTargets({ source: context.locationsSource, availability: context.availability, stores })
  // Grouping keeps the shared display order (compareStores(): displayOrder, then
  // name, then _id). Groups appear in the order of their kind's first store, and
  // within a group stores keep that order. A kind's later stores join its group
  // even when another kind's store comes between them in the overall order.
  const byKind = new Map<StoreKind, HomeStoreRowView[]>()
  for (const store of stores) {
    const rows = byKind.get(store.kind) ?? []
    rows.push({
      id: store.id,
      anchorId: store.anchorId,
      name: store.name,
      place: store.address ?? store.areaLabel,
      href: storeHref(store.slug, targets),
      visit: storeVisitSummary(store, context.today),
    })
    byKind.set(store.kind, rows)
  }
  return {
    eyebrow: cleanText(section.eyebrow),
    title: cleanText(section.title)!,
    intro: cleanText(section.intro),
    image: cleanImage(section.image),
    groups: [...byKind].map(([kind, rows]) => ({
      kind,
      label: STORE_KIND_LABELS[kind][rows.length > 1 ? 1 : 0],
      stores: rows,
    })),
    ctaHref: targets.contactHref,
  }
}

export function resolveHomepage(page: SanityHomePage | null | undefined, context: HomepageContext): HomepageView {
  const hero = page?.hero
  if (!page || !complete('hero', hero)) return { mode: 'fallback' }

  const story = page.aboutTeaser
  const craft = page.craftProcess
  const statement = page.brandStatement
  const storesSection = page.storesSection

  const stages: HomeCraftStageView[] = complete('craft', craft)
    ? (Array.isArray(craft.stages) ? craft.stages : []).filter(isStageStarted).map((stage, index) => ({
        key: cleanText(stage._key) ?? String(index),
        title: cleanText(stage.title)!,
        body: cleanText(stage.body),
        image: cleanImage(stage.image),
      }))
    : []

  const quote = complete('brandStatement', statement) ? stripQuoteMarks(statement.quote) : null

  return {
    mode: 'cms',
    hero: {
      eyebrow: cleanText(hero.eyebrow),
      headline: cleanText(hero.headline)!,
      subheadline: cleanText(hero.subheadline),
      image: cleanImage(hero.image)!,
      cta: renderableCta(hero.cta, context.availability),
    },
    story: complete('story', story)
      ? {
          eyebrow: cleanText(story.eyebrow),
          headline: cleanText(story.headline)!,
          paragraphs: paragraphs(story.body),
          image: cleanImage(story.image)!,
          detailImage: cleanImage(story.detailImage),
        }
      : null,
    craft:
      stages.length > 0 && complete('craft', craft)
        ? {
            eyebrow: cleanText(craft.eyebrow),
            title: cleanText(craft.title)!,
            intro: cleanText(craft.intro),
            stages,
            stageImages: stages.some((stage) => stage.image),
          }
        : null,
    statement: quote ? { quote, attribution: cleanText(statement!.attribution) } : null,
    stores: complete('stores', storesSection) ? resolveStores(storesSection, context) : null,
    seo: page.seo ?? null,
  }
}

/**
 * Inputs for buildMetadata() (lib/seo/buildMetadata.ts) matching what renders:
 *  - fallback: the fallback copy; the document's SEO is ignored, since its
 *    content is not shown;
 *  - CMS: the page SEO, then the hero subheadline (description) and hero
 *    image (social image) as fallbacks.
 * Site defaults and the site title are applied by buildMetadata().
 */
export function homepageMetadataInput(view: HomepageView): {
  seo: SanitySeo | null
  fallbackDescription: string | null
  fallbackOgImageUrl: string | null
} {
  if (view.mode === 'fallback') return { seo: null, fallbackDescription: FALLBACK_INTRO, fallbackOgImageUrl: null }
  return { seo: view.seo, fallbackDescription: view.hero.subheadline, fallbackOgImageUrl: view.hero.image.url }
}
