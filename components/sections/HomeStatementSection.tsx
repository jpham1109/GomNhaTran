import type { HomeStatementView } from '@/lib/home/homepage'
import Reveal from '@/components/Reveal'
import { Logo } from '@/components/icons/Logo'
import { cn } from '@/lib/cn'

/**
 * Quotes longer than this many characters (of HOME_LIMITS.quote, 200) step
 * down on phones: at the display size a 200-character Vietnamese quote runs to
 * about eleven lines of nine to twelve characters at 320px. From sm, and for
 * shorter quotes, the approved size applies.
 */
const LONG_QUOTE = 120

// Brand statement (v0 `brand-statement.tsx`). The quotation marks are added
// here; any the editor typed at either end were removed by the view model.
// The seal is decorative (Logo is aria-hidden by default), so assistive
// technology reads only the quotation and its attribution.
export default function HomeStatementSection({ statement }: { statement: HomeStatementView }) {
  const long = statement.quote.length > LONG_QUOTE
  return (
    <section className="section-y">
      <Reveal className="mx-auto flex max-w-4xl flex-col items-center gap-10 px-gutter text-center">
        <Logo variant="mono" className="aspect-[938/1290] h-16 w-auto text-bamboo-main" />
        <figure className="flex flex-col items-center gap-8">
          <blockquote>
            <p
              className={cn(
                'font-serif text-h1 leading-[1.16] font-normal italic text-balance break-words',
                // Long quotes on phones: smaller, with room for stacked Vietnamese diacritics.
                long && 'max-sm:text-[1.75rem] max-sm:leading-[1.32]',
              )}
            >
              {`“${statement.quote}”`}
            </p>
          </blockquote>
          {statement.attribution && (
            <figcaption className="text-label font-medium text-bamboo-main">{statement.attribution}</figcaption>
          )}
        </figure>
      </Reveal>
    </section>
  )
}
