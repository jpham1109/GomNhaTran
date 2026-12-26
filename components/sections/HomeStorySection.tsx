import type { HomeStoryView } from '@/lib/home/homepage'
import Media from '@/components/Media'
import Reveal from '@/components/Reveal'
import Eyebrow from '@/components/Eyebrow'
import { cn } from '@/lib/cn'

// Story teaser (v0 `story-teaser.tsx`): main image with an optional detail
// image overlapping its corner, then the copy. No CTA: the story CTA is an
// inactive legacy field until Our Story ships.
//
// The detail image's 8px frame is the page colour, so it reads as a gap, not
// an edge. Below lg the frame overhangs the column by its own width (-right-2,
// into the gutter), so the visible photographs span the content column evenly:
// main image flush left, detail image flush right. From lg the composition sits
// in its grid column as designed.
export default function HomeStorySection({ story }: { story: HomeStoryView }) {
  const { detailImage } = story
  return (
    <section aria-labelledby="home-story-title" className="section-y">
      <div className="container-page grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-8">
        <Reveal className="relative lg:col-span-6">
          <Media
            image={story.image}
            sizes="(min-width: 1024px) 45vw, 88vw"
            className={cn('aspect-[4/5] rounded-xs', detailImage ? 'w-[88%] lg:w-[86%]' : 'w-full')}
          />
          {detailImage && (
            <Media
              image={detailImage}
              sizes="(min-width: 1024px) 18vw, 40vw"
              className="absolute -right-2 -bottom-10 aspect-square w-[42%] rounded-xs border-8 border-panel md:-bottom-14 lg:right-0 lg:w-[38%]"
            />
          )}
        </Reveal>
        <Reveal
          delay={120}
          className={cn('flex flex-col gap-7 lg:col-span-5 lg:col-start-8 lg:justify-center lg:pt-0', detailImage && 'pt-10')}
        >
          {story.eyebrow && <Eyebrow>{story.eyebrow}</Eyebrow>}
          <h2 id="home-story-title" className="max-w-[16ch] font-serif text-h2 leading-[1.2] font-normal text-balance break-words">
            {story.headline}
          </h2>
          <div className="flex max-w-prose flex-col gap-5 text-body-lg text-text-secondary">
            {story.paragraphs.map((paragraph, index) => (
              <p key={index} className="text-pretty whitespace-pre-line break-words">
                {paragraph}
              </p>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
