import type { HomeCraftView } from '@/lib/home/homepage'
import Media from '@/components/Media'
import Reveal from '@/components/Reveal'
import Eyebrow from '@/components/Eyebrow'
import { cn } from '@/lib/cn'

/** Up to four stages sit in one desktop row; more continue as a scroll strip. */
const DESKTOP_GRID: Record<number, string> = {
  2: 'lg:grid lg:grid-cols-2',
  3: 'lg:grid lg:grid-cols-3',
  4: 'lg:grid lg:grid-cols-4',
}

// Craft process (v0 `craft-process.tsx`) on the muted band. Stages scroll
// horizontally on small screens (and on desktop beyond four). Image frames
// appear only when at least one stage has an image; stages without one then
// show the brand seal, so the row stays aligned.
export default function HomeCraftSection({ craft }: { craft: HomeCraftView }) {
  const grid = DESKTOP_GRID[craft.stages.length]
  return (
    <section aria-labelledby="home-craft-title" className="section-y bg-image-placeholder">
      {/* No inline padding here: the stage list scrolls edge to edge and applies the gutter itself. */}
      <div className="mx-auto flex max-w-(--container-page) flex-col gap-14 lg:gap-20">
        <Reveal className="grid grid-cols-1 gap-6 px-gutter lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col gap-5 lg:col-span-6">
            {craft.eyebrow && <Eyebrow>{craft.eyebrow}</Eyebrow>}
            <h2 id="home-craft-title" className="max-w-[18ch] font-serif text-h2 leading-[1.2] font-normal text-balance break-words">
              {craft.title}
            </h2>
          </div>
          {craft.intro && (
            <p className="text-body-lg text-text-secondary text-pretty break-words lg:col-span-4 lg:col-start-9 lg:self-end">
              {craft.intro}
            </p>
          )}
        </Reveal>

        {/* Focusable so keyboard users can scroll the strip with arrow keys. */}
        <ol
          aria-labelledby="home-craft-title"
          tabIndex={0}
          className={cn(
            'flex snap-x snap-mandatory scroll-px-(--gutter) gap-5 overflow-x-auto px-gutter pb-4 [scrollbar-width:none] focus-visible:outline-offset-[-2px] lg:gap-8',
            grid && cn(grid, 'lg:snap-none lg:overflow-visible lg:pb-0'),
          )}
        >
          {craft.stages.map((stage, index) => (
            <li
              key={stage.key}
              className={cn(
                'w-[78vw] shrink-0 snap-start sm:w-[44vw]',
                grid ? 'lg:w-auto' : 'lg:w-80',
                craft.stageImages && index % 2 === 1 && 'lg:mt-24',
              )}
            >
              <Reveal delay={Math.min(index, 3) * 110} className="flex flex-col gap-5">
                {craft.stageImages ? (
                  <Media image={stage.image} sizes="(min-width: 1024px) 22vw, 78vw" className="aspect-[3/4] rounded-xs bg-panel" />
                ) : (
                  <span aria-hidden="true" className="block h-px w-full bg-text-primary/15" />
                )}
                <div className="flex flex-col gap-2">
                  <h3 className="font-serif text-h3 leading-[1.28] font-normal break-words">{stage.title}</h3>
                  {stage.body && <p className="max-w-[34ch] text-body text-text-secondary text-pretty break-words">{stage.body}</p>}
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
