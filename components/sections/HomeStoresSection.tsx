import Link from 'next/link'
import type { HomeStoresView } from '@/lib/home/homepage'
import Media from '@/components/Media'
import Reveal from '@/components/Reveal'
import Eyebrow from '@/components/Eyebrow'
import HomeStoreList from '@/components/sections/HomeStoreList'
import { buttonPrimary } from '@/components/buttonStyles'
import { cn } from '@/lib/cn'

// Our stores (v0 `our-stores.tsx`): section copy from the Homepage document,
// stores from getStores() only (never entered on the Homepage). The button
// label is application-controlled; it links to the Contact page and is left
// out while that page cannot be linked to.
export default function HomeStoresSection({ stores }: { stores: HomeStoresView }) {
  return (
    <section id="stores" aria-labelledby="home-stores-title" className={stores.image ? 'section-b' : 'section-y'}>
      {stores.image && (
        <Media image={stores.image} sizes="100vw" className="aspect-[4/3] w-full sm:aspect-[16/9] lg:aspect-[21/8]" />
      )}
      <div className={cn('container-page grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-8', stores.image && 'pt-14 md:pt-20 lg:pt-24')}>
        <Reveal className="flex flex-col items-start gap-6 lg:col-span-5">
          {stores.eyebrow && <Eyebrow>{stores.eyebrow}</Eyebrow>}
          <h2 id="home-stores-title" className="max-w-[18ch] font-serif text-h2 leading-[1.2] font-normal text-balance break-words">
            {stores.title}
          </h2>
          {stores.intro && <p className="max-w-prose text-body-lg text-text-secondary text-pretty break-words">{stores.intro}</p>}
          {stores.ctaHref && (
            <div className="pt-2">
              <Link href={stores.ctaHref} className={buttonPrimary}>
                Visit our stores
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          )}
        </Reveal>
        <Reveal delay={120} className="lg:col-span-6 lg:col-start-7">
          <HomeStoreList groups={stores.groups} />
        </Reveal>
      </div>
    </section>
  )
}
