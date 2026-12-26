import type { HomeHeroView } from '@/lib/home/homepage'
import Media from '@/components/Media'
import SmartLink from '@/components/SmartLink'
import Eyebrow from '@/components/Eyebrow'
import { buttonPrimary } from '@/components/buttonStyles'

// Homepage hero (v0 `hero.tsx`). Below lg the copy sits above the image; from
// lg the image fills the section behind the copy, with the paper-toned
// .hero-scrim (app/globals.css) keeping the copy legible on any photograph.
// The sticky Navbar is in the document flow, so no header offset is needed;
// from lg the section fills the rest of the first screen.
//
// Headings use the Vietnamese-safe line height whatever the language, since
// editor text carries no language tag (localization is undecided).
export default function HomeHeroSection({ hero }: { hero: HomeHeroView }) {
  return (
    <section
      aria-labelledby="home-hero-title"
      className="relative flex flex-col overflow-hidden lg:min-h-[calc(100svh-var(--header-height))] lg:justify-end"
    >
      <div className="container-page relative z-10">
        <div className="hero-copy flex flex-col items-start gap-6 pt-14 pb-10 md:pt-20 lg:max-w-(--hero-copy-width) lg:pt-16 lg:pb-24">
          {hero.eyebrow && <Eyebrow>{hero.eyebrow}</Eyebrow>}
          <h1 id="home-hero-title" className="max-w-[11ch] font-serif text-display leading-[1.14] font-normal text-balance break-words">
            {hero.headline}
          </h1>
          {hero.subheadline && <p className="max-w-md text-body-lg text-text-secondary text-pretty">{hero.subheadline}</p>}
          {hero.cta && (
            <div className="pt-2">
              <SmartLink link={hero.cta.link} className={buttonPrimary}>
                {hero.cta.label}
                <span aria-hidden="true">→</span>
              </SmartLink>
            </div>
          )}
        </div>
      </div>
      <Media
        image={hero.image}
        priority
        sizes="100vw"
        className="aspect-[4/5] w-full sm:aspect-[16/10] lg:absolute lg:inset-0 lg:aspect-auto"
        imageClassName="hero-image"
      />
      <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0 hidden lg:block" />
    </section>
  )
}
