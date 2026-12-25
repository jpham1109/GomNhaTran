import type { Metadata } from 'next'
import { getHomePage, getPageAvailability, getSiteSettings } from '@/lib/sanity/queries'
import { buildMetadata } from '@/lib/seo/buildMetadata'
import { HOMEPAGE_SOURCE, loadHomepage } from '@/lib/home/homepageSource'
import { SITE_NAME, DESCRIPTOR } from '@/lib/brand'
import HeroSection from '@/components/sections/HeroSection'
import FeaturedCollectionsSection from '@/components/sections/FeaturedCollectionsSection'
import FeaturedProductsSection from '@/components/sections/FeaturedProductsSection'
import TeaserSection from '@/components/sections/TeaserSection'
import HomeFallbackSection from '@/components/sections/HomeFallbackSection'

// Fallback copy while the Homepage renders its fallback (HOMEPAGE_SOURCE) or
// no homePage document is published.
const FALLBACK_INTRO = 'Handcrafted ceramics from our family studio in Bát Tràng.'

export async function generateMetadata(): Promise<Metadata> {
	const [page, settings] = await Promise.all([loadHomepage(HOMEPAGE_SOURCE, getHomePage), getSiteSettings()])
	return buildMetadata({
		seo: page?.seo,
		defaultSeo: settings?.defaultSeo,
		siteTitle: settings?.siteTitle?.trim() || SITE_NAME,
		fallbackDescription: page ? undefined : FALLBACK_INTRO,
		fallbackOgImageUrl: page?.hero?.image?.url,
	})
}

export default async function HomePage() {
	// Calls are deduped within this request via React cache() in queries.ts.
	// The document is read only after the reviewed Homepage cutover (PR 5).
	const page = await loadHomepage(HOMEPAGE_SOURCE, getHomePage)

	// The homepage must render before its document is published, so `/` (and
	// the logo link) never leads to a 404.
	if (!page) {
		const [settings, availability] = await Promise.all([getSiteSettings(), getPageAvailability()])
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

	return (
		<main>
			<HeroSection hero={page.hero} priority />
			{page.featuredCollections && (
				<FeaturedCollectionsSection section={page.featuredCollections} />
			)}
			{page.featuredProducts && (
				<FeaturedProductsSection section={page.featuredProducts} />
			)}
			{page.aboutTeaser && <TeaserSection teaser={page.aboutTeaser} />}
		</main>
	)
}
