import Link from 'next/link'

type HomeFallbackSectionProps = {
  siteName: string
  descriptor: string
  intro: string
  // Only passed when the Stores & Contact page is published, so the fallback
  // never links to a page that 404s.
  contactHref?: string
}

// Minimal brand page rendered by `/` while no homePage document is published.
// Deliberately content-light: no placeholder imagery, products or collections.
export default function HomeFallbackSection({
  siteName,
  descriptor,
  intro,
  contactHref,
}: HomeFallbackSectionProps) {
  return (
    <header className="container-page hero-copy flex flex-col items-start gap-6 pt-16 pb-24 md:pt-24 md:pb-32 lg:pt-32 lg:pb-44">
      <p lang="vi" className="flex items-center gap-3 text-label font-medium text-bamboo-main">
        <span aria-hidden="true" className="h-px w-6 bg-current opacity-60" />
        {descriptor}
      </p>
      <h1 lang="vi" className="font-serif text-display font-normal text-balance break-words">
        {siteName}
      </h1>
      <p className="max-w-prose text-body-lg text-text-secondary text-pretty">{intro}</p>
      {contactHref && (
        <Link
          href={contactHref}
          className="mt-2 inline-flex min-h-12 items-center justify-center gap-3 rounded-xs border border-text-primary/30 px-6 text-nav font-medium transition-colors duration-300 ease-calm hover:border-text-primary hover:bg-text-primary/4"
        >
          Visit our stores
          <span aria-hidden="true">→</span>
        </Link>
      )}
    </header>
  )
}
