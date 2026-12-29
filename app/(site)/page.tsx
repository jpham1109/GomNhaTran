import type { Metadata } from 'next'
import { cache } from 'react'
import { getHomePage, getPageAvailability, getSiteSettings, getStores } from '@/lib/sanity/queries'
import { buildMetadata } from '@/lib/seo/buildMetadata'
import { HOMEPAGE_SOURCE, readHomepage } from '@/lib/home/homepageSource'
import { getDraftHomepageReader, getPreviewState } from '@/lib/preview/server'
import { FALLBACK_INTRO, homepageMetadataInput, resolveHomepage, type HomepageView } from '@/lib/home/homepage'
import { LOCATIONS_SOURCE } from '@/lib/contact/contentSources'
import { vietnamDate } from '@/lib/stores/openingHours'
import type { PageAvailability } from '@/lib/sanity/types'
import { SITE_NAME, DESCRIPTOR } from '@/lib/brand'
import HomeFallbackSection from '@/components/sections/HomeFallbackSection'
import HomeHeroSection from '@/components/sections/HomeHeroSection'
import HomeStorySection from '@/components/sections/HomeStorySection'
import HomeCraftSection from '@/components/sections/HomeCraftSection'
import HomeStatementSection from '@/components/sections/HomeStatementSection'
import HomeStoresSection from '@/components/sections/HomeStoresSection'
import PreviewUnavailable from '@/components/PreviewUnavailable'

type SearchParams = Promise<Record<string, string | string[] | undefined>>
type Props = { searchParams: SearchParams }

// `view` is null only in preview, when draft content could not be read.
type HomepageData = { view: HomepageView | null; availability: PageAvailability }
type FixtureParams = { fixture: string | null; stores: string | null; contact: string | null; locations: string | null }

const NO_FIXTURE: FixtureParams = { fixture: null, stores: null, contact: null, locations: null }

// Development-only: `?fixture=<name>` (plus `stores`, `contact`, `locations`)
// previews the Homepage with local fixtures (lib/dev/homeFixtures.ts),
// whatever HOMEPAGE_SOURCE says. Production never reads searchParams, so the
// route stays static and the fixture module is eliminated from the build.
// Fixtures are never written to Sanity.
async function fixtureParams(searchParams: SearchParams): Promise<FixtureParams> {
	if (process.env.NODE_ENV === 'production') return NO_FIXTURE
	const params = await searchParams
	const first = (key: string) => [params[key]].flat()[0] ?? null
	return { fixture: first('fixture'), stores: first('stores'), contact: first('contact'), locations: first('locations') }
}

// Published Homepage content: the cached public queries (lib/sanity/queries.ts).
const PUBLISHED = { page: getHomePage, stores: getStores }

// Draft Homepage content, or null when it cannot be read: preview no longer
// configured, the draft client failing to initialize, or the read failing.
// The error and the client are never logged: it is enough to know that the
// read failed.
async function readDraftHomepage() {
	try {
		const reader = getDraftHomepageReader()
		if (reader) return await readHomepage(HOMEPAGE_SOURCE, reader)
	} catch {}
	console.error('[preview] Draft Homepage content could not be read; showing a notice instead.')
	return null
}

// One resolution per request, shared by the page and its metadata so both
// describe the same content (lib/home/homepage.ts). The document is read only
// through the reviewed source switch (lib/home/homepageSource.ts), in preview
// too: with 'fallback', preview shows the fallback.
//
// Draft preview (PR 6, lib/preview/): only when the preview state is
// 'active' are the Homepage and Stores read as drafts, uncached, through the
// same queries, store policy and view model. Page availability, site settings
// and navigation stay published. If a draft read fails (e.g. a revoked token),
// nothing is rendered but a notice: never published content that could be
// mistaken for the preview.
const loadHomepageData = cache(async function loadHomepageData(
	fixture: string | null,
	stores: string | null,
	contact: string | null,
	locations: string | null,
	preview: boolean,
): Promise<HomepageData> {
	const today = vietnamDate()
	if (process.env.NODE_ENV !== 'production' && fixture) {
		const { getHomeFixture } = await import('@/lib/dev/homeFixtures')
		const data = getHomeFixture(fixture, { stores, contact, locations })
		if (data) {
			const view = resolveHomepage(data.page, { availability: data.availability, stores: data.stores, locationsSource: data.locationsSource, today })
			return { view, availability: data.availability }
		}
	}
	const [content, availability] = await Promise.all([
		preview ? readDraftHomepage() : readHomepage(HOMEPAGE_SOURCE, PUBLISHED),
		getPageAvailability(),
	])
	if (!content) return { view: null, availability }
	const view = resolveHomepage(content.page, { availability, stores: content.stores, locationsSource: LOCATIONS_SOURCE, today })
	return { view, availability }
})

const loadForRequest = async (searchParams: SearchParams) => {
	const [{ fixture, stores, contact, locations }, preview] = await Promise.all([fixtureParams(searchParams), getPreviewState()])
	return loadHomepageData(fixture, stores, contact, locations, preview === 'active')
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
	const [{ view }, settings] = await Promise.all([loadForRequest(searchParams), getSiteSettings()])
	if (!view) return { title: 'Bản xem trước không khả dụng' }
	return buildMetadata({
		...homepageMetadataInput(view),
		defaultSeo: settings?.defaultSeo,
		siteTitle: settings?.siteTitle?.trim() || SITE_NAME,
	})
}

export default async function HomePage({ searchParams }: Props) {
	const { view, availability } = await loadForRequest(searchParams)

	if (!view) {
		return (
			<main className="surface-paper">
				<PreviewUnavailable />
			</main>
		)
	}

	// The homepage must render before its document is published (or while its
	// hero is incomplete), so `/` (and the logo link) never leads to a 404.
	if (view.mode === 'fallback') {
		const settings = await getSiteSettings()
		return (
			<main className="surface-paper">
				<HomeFallbackSection
					siteName={settings?.siteTitle?.trim() || SITE_NAME}
					descriptor={DESCRIPTOR}
					intro={FALLBACK_INTRO}
					contactHref={availability.contactPage ? '/contact' : undefined}
				/>
			</main>
		)
	}

	// Each optional section is rendered only when the view model includes it,
	// so an incomplete section leaves no heading, container or spacing behind.
	return (
		<main className="surface-paper">
			<HomeHeroSection hero={view.hero} />
			{view.story && <HomeStorySection story={view.story} />}
			{view.craft && <HomeCraftSection craft={view.craft} />}
			{view.statement && <HomeStatementSection statement={view.statement} />}
			{view.stores && <HomeStoresSection stores={view.stores} />}
		</main>
	)
}
