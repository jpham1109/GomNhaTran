import Link from 'next/link'
import { getSiteSettings, getNavigation, getPageAvailability } from '@/lib/sanity/queries'
import type { SanityNavItem } from '@/lib/sanity/types'
import { isNavigable } from '@/lib/links/navigationPolicy'
import { SITE_NAME, DESCRIPTOR } from '@/lib/brand'
import { Logo } from '@/components/icons/Logo'
import NavLink from '@/components/NavLink'
import MobileMenu from '@/components/MobileMenu'

// Shown until a navigation document is published. Written as CMS link objects
// so fallback and CMS items go through the same resolver (resolveLink) and the
// same navigation policy (isNavigable), which currently hides Collections and
// Our Story; they reappear here when their policy changes.
const FALLBACK_NAV: SanityNavItem[] = [
  {
    _key: 'collections',
    label: 'Collections',
    link: { linkType: 'page', page: 'collections', internalLink: null, href: null },
  },
  {
    _key: 'about',
    label: 'Our Story',
    link: { linkType: 'internal', internalLink: { _type: 'aboutPage', slug: null }, href: null },
  },
  {
    _key: 'contact',
    label: 'Stores & Contact',
    link: { linkType: 'internal', internalLink: { _type: 'contactPage', slug: null }, href: null },
  },
]

// Underline grows from the left on hover and stays for the active route.
// Drawn with ::after because the global unlayered `a` rule in globals.css
// overrides text-decoration utilities on links.
const desktopLink =
  "relative py-2 text-nav font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-500 after:ease-calm after:content-[''] hover:after:scale-x-100 data-active:after:scale-x-100"

export default async function Navbar() {
  const [settings, nav, availability] = await Promise.all([
    getSiteSettings(),
    getNavigation(),
    getPageAvailability(),
  ])
  const mainNav = nav?.mainNav ?? []
  const items = (mainNav.length > 0 ? mainNav : FALLBACK_NAV).filter((item) =>
    isNavigable(item.link, availability),
  )

  return <NavbarContent siteName={settings?.siteTitle?.trim() || SITE_NAME} items={items} />
}

type NavbarContentProps = {
  siteName: string
  items: SanityNavItem[]
}

// Presentational header, separated from data fetching so it renders the same
// way for CMS navigation and the fallback.
export function NavbarContent({ siteName, items }: NavbarContentProps) {
  return (
    <header className="surface-paper sticky top-0 z-40 w-full">
      <div className="container-page flex items-center justify-between gap-4 py-4 sm:gap-6 lg:py-6">
        <Link href="/" aria-label={`${siteName}, home`} className="flex min-w-0 items-center gap-3 lg:gap-4">
          <Logo variant="mono" className="aspect-[938/1290] h-12 w-auto shrink-0 lg:h-16" />
          <span className="flex min-w-0 flex-col leading-none">
            <span lang="vi" className="font-serif text-[1.375rem] tracking-tight whitespace-nowrap lg:text-[1.75rem]">
              {siteName}
            </span>
            <span
              lang="vi"
              className="mt-1.5 text-[0.6875rem] font-medium tracking-[0.16em] uppercase opacity-75 lg:text-xs"
            >
              {DESCRIPTOR}
            </span>
          </span>
        </Link>

        {items.length > 0 && (
          <nav aria-label="Primary" className="hidden md:block">
            <ul className="m-0 flex list-none items-center gap-8 p-0 lg:gap-10">
              {items.map((item) => (
                <li key={item._key}>
                  <NavLink link={item.link} className={desktopLink}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {items.length > 0 && <MobileMenu items={items} />}
      </div>
    </header>
  )
}
