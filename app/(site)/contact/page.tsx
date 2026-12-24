import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getContactPage, getSiteSettings, getStores } from '@/lib/sanity/queries'
import { buildMetadata } from '@/lib/seo/buildMetadata'
import { BUSINESS_CONTACT_SOURCE, LOCATIONS_SOURCE, type LocationsSource } from '@/lib/contact/contentSources'
import { resolveBusinessContact } from '@/lib/contact/businessContact'
import { resolveContactLocations } from '@/lib/contact/locations'
import type { PublicStore } from '@/lib/stores/stores'
import { vietnamDate } from '@/lib/stores/openingHours'
import ContactSection from '@/components/sections/ContactSection'

type Props = {
  searchParams: Promise<{ fixture?: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  const [page, settings] = await Promise.all([
    getContactPage(),
    getSiteSettings(),
  ])
  return buildMetadata({
    seo: page?.seo,
    defaultSeo: settings?.defaultSeo,
    siteTitle: settings?.siteTitle,
  })
}

// Development-only: `?fixture=<name>` previews the shared-store rendering with
// local fixtures (lib/dev/storeFixtures.ts), whatever LOCATIONS_SOURCE says.
// Production never reads searchParams, so the route stays static and the
// fixture module is eliminated from the build. Fixtures are never written to Sanity.
async function loadStores(searchParams: Props['searchParams']): Promise<{ source: LocationsSource; stores: PublicStore[] }> {
  if (process.env.NODE_ENV !== 'production') {
    const { fixture } = await searchParams
    if (fixture) {
      const { getStoreFixture } = await import('@/lib/dev/storeFixtures')
      const stores = getStoreFixture(fixture)
      if (stores) return { source: 'stores', stores }
    }
  }
  return { source: LOCATIONS_SOURCE, stores: LOCATIONS_SOURCE === 'stores' ? await getStores() : [] }
}

export default async function ContactPage({ searchParams }: Props) {
  const [page, settings, { source, stores }] = await Promise.all([
    getContactPage(),
    // Site settings are read only after the business contact cutover.
    BUSINESS_CONTACT_SOURCE === 'siteSettings' ? getSiteSettings() : Promise.resolve(null),
    loadStores(searchParams),
  ])
  if (!page) notFound()

  const contact = resolveBusinessContact(BUSINESS_CONTACT_SOURCE, { contactPage: page, siteSettings: settings })
  const locations = resolveContactLocations(source, { legacyLocations: page.locations, stores })

  return (
    <main>
      <ContactSection page={page} contact={contact} locations={locations} today={vietnamDate()} />
    </main>
  )
}
