import type { Metadata } from 'next'
import { cache } from 'react'
import { getHomePage, getPageAvailability, getSiteSettings, getStores } from '@/lib/sanity/queries'
import { buildMetadata } from '@/lib/seo/buildMetadata'
import { HOMEPAGE_SOURCE, loadHomepage } from '@/lib/home/homepageSource'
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

type HomepageData = { view: HomepageView; availability: PageAvailability }

// One resolution per request, shared by the page and its metadata so both
// describe the same content (lib/home/homepage.ts). The document is read only
// through the reviewed source switch (lib/home/homepageSource.ts).
const loadHomepageData = cache(async function loadHomepageData(): Promise<HomepageData> {
	const [page, availability] = await Promise.all([loadHomepage(HOMEPAGE_SOURCE, getHomePage), getPageAvailability()])
	// Stores are read only when there is a document to render them in.
	const stores = page ? await getStores() : []
	const view = resolveHomepage(page, { availability, stores, locationsSource: LOCATIONS_SOURCE, today: vietnamDate() })
	return { view, availability }
})

export async function generateMetadata(): Promise<Metadata> {
	const [{ view }, settings] = await Promise.all([loadHomepageData(), getSiteSettings()])
	return buildMetadata({
		...homepageMetadataInput(view),
		defaultSeo: settings?.defaultSeo,
		siteTitle: settings?.siteTitle?.trim() || SITE_NAME,
	})
}

export default async function HomePage() {
	const { view, availability } = await loadHomepageData()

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
