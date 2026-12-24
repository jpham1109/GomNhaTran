/**
 * Homepage section states: one definition shared by Studio validation
 * (sanity/homeValidation.ts) and, from PR 5, rendering.
 *
 * Every helper accepts any value without throwing, in either shape:
 *  - raw Studio documents: images are `{ asset: { asset: { _ref } }, alt }`,
 *    CTA destinations are references `{ _ref }`;
 *  - GROQ projections: images are `{ url, alt }`, CTA destinations are
 *    dereferenced (`{ _type, slug }` or null).
 *
 * States:
 *  - absent:     missing, or nothing meaningful (blank text, empty lists,
 *                images without an upload, an untouched CTA);
 *  - incomplete: started, but without the minimum content below (a Studio
 *                warning; the section is not rendered);
 *  - invalid:    content that breaks a rule (too long, an uploaded image
 *                without alt text, a partial CTA, too many stages); the
 *                Studio reports these as errors on the fields themselves;
 *  - complete:   rendered (PR 5).
 *
 * Minimum content for a complete section:
 *  - hero (the only required section): headline and image;
 *  - story (`aboutTeaser`): headline, body and image;
 *  - craft: title and 2–8 stages, every stage complete (a stage is complete
 *    with a title; its text and image are optional);
 *  - brand statement: quote;
 *  - stores: title (PR 5 also needs at least one eligible store).
 *
 * Imported by the Studio, the app and tests, so it uses no path aliases.
 */

import { ctaState } from '../links/cta'

export const HOME_LIMITS = {
  eyebrow: 40,
  heroHeadline: 60,
  heroSubheadline: 120,
  title: 60,
  storyBody: 600,
  intro: 200,
  stageTitle: 40,
  stageBody: 200,
  quote: 200,
  attribution: 60,
  minStages: 2,
  maxStages: 8,
} as const

export type SectionKind = 'hero' | 'story' | 'craft' | 'brandStatement' | 'stores'
export type SectionStatus = 'absent' | 'incomplete' | 'invalid' | 'complete'
export type SectionState = {
  status: SectionStatus
  /** Missing minimum content (keys of SECTION_PARTS), when incomplete or invalid. */
  missing: string[]
  /** Rule violations (keys of SECTION_PROBLEMS), when invalid. */
  problems: string[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const hasText = (value: unknown) => text(value).length > 0
const tooLong = (value: unknown, max: number) => text(value).length > max

/** Whether an image has an upload: raw `asset.asset._ref` or projected `url`. */
export function hasImageAsset(image: unknown): boolean {
  if (!isRecord(image)) return false
  if (hasText(image.url)) return true
  const asset = image.asset
  if (!isRecord(asset)) return false
  // imageWithAlt.asset is a Sanity image: { asset: { _ref } } (an unfinished upload has none).
  return isRecord(asset.asset) && hasText(asset.asset._ref)
}

export type ImageStatus = 'absent' | 'missingAlt' | 'complete'

/** An image without an upload is absent, whatever else it holds. */
export function imageState(image: unknown): ImageStatus {
  if (!hasImageAsset(image)) return 'absent'
  return isRecord(image) && hasText(image.alt) ? 'complete' : 'missingAlt'
}

function hasContent(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0
  if (Array.isArray(value)) return value.some(hasContent)
  if (!isRecord(value)) return value !== undefined && value !== null && value !== false
  if ('asset' in value || 'url' in value) return hasImageAsset(value)
  // A CTA: only a label or an active destination counts (not the default link type).
  if (value._type === 'cta' || 'label' in value || 'link' in value) return ctaState(value) !== 'absent'
  return Object.entries(value).some(([key, v]) => !key.startsWith('_') && hasContent(v))
}

type Check = { missing: string[]; problems: string[] }

function checkImage(check: Check, image: unknown, name: string, required: boolean) {
  const state = imageState(image)
  if (state === 'missingAlt') check.problems.push(`${name}Alt`)
  if (required && state === 'absent') check.missing.push(name)
}

function checkText(check: Check, value: unknown, name: string, max: number, required: boolean) {
  if (tooLong(value, max)) check.problems.push(`${name}TooLong`)
  if (required && !hasText(value)) check.missing.push(name)
}

function checkCta(check: Check, cta: unknown) {
  if (ctaState(cta) === 'partial') check.problems.push('ctaPartial')
}

/** A craft stage with any content; empty stage objects are ignored. */
export function isStageStarted(stage: unknown): boolean {
  return hasContent(stage)
}

export function isStageComplete(stage: unknown): boolean {
  if (!isRecord(stage) || !hasText(stage.title) || tooLong(stage.title, HOME_LIMITS.stageTitle)) return false
  if (tooLong(stage.body, HOME_LIMITS.stageBody)) return false
  return imageState(stage.image) !== 'missingAlt'
}

function inspect(kind: SectionKind, section: Record<string, unknown>): Check {
  const check: Check = { missing: [], problems: [] }
  switch (kind) {
    case 'hero':
      checkText(check, section.eyebrow, 'eyebrow', HOME_LIMITS.eyebrow, false)
      checkText(check, section.headline, 'headline', HOME_LIMITS.heroHeadline, true)
      checkText(check, section.subheadline, 'subheadline', HOME_LIMITS.heroSubheadline, false)
      checkImage(check, section.image, 'image', true)
      checkCta(check, section.cta)
      break
    case 'story':
      // The story CTA is an inactive legacy field (Our Story is deferred): ignored.
      checkText(check, section.eyebrow, 'eyebrow', HOME_LIMITS.eyebrow, false)
      checkText(check, section.headline, 'headline', HOME_LIMITS.title, true)
      checkText(check, section.body, 'body', HOME_LIMITS.storyBody, true)
      checkImage(check, section.image, 'image', true)
      checkImage(check, section.detailImage, 'detailImage', false)
      break
    case 'craft': {
      checkText(check, section.eyebrow, 'eyebrow', HOME_LIMITS.eyebrow, false)
      checkText(check, section.title, 'title', HOME_LIMITS.title, true)
      checkText(check, section.intro, 'intro', HOME_LIMITS.intro, false)
      const stages = Array.isArray(section.stages) ? section.stages.filter(isStageStarted) : []
      if (stages.length > HOME_LIMITS.maxStages) check.problems.push('tooManyStages')
      if (stages.length < HOME_LIMITS.minStages) check.missing.push('stages')
      stages.forEach((stage) => {
        const s = isRecord(stage) ? stage : {}
        if (tooLong(s.title, HOME_LIMITS.stageTitle)) check.problems.push('stageTitleTooLong')
        if (tooLong(s.body, HOME_LIMITS.stageBody)) check.problems.push('stageBodyTooLong')
        if (imageState(s.image) === 'missingAlt') check.problems.push('stageImageAlt')
        if (!hasText(s.title)) check.missing.push('stageTitle')
      })
      break
    }
    case 'brandStatement':
      checkText(check, section.quote, 'quote', HOME_LIMITS.quote, true)
      checkText(check, section.attribution, 'attribution', HOME_LIMITS.attribution, false)
      break
    case 'stores':
      checkText(check, section.eyebrow, 'eyebrow', HOME_LIMITS.eyebrow, false)
      checkText(check, section.title, 'title', HOME_LIMITS.title, true)
      checkText(check, section.intro, 'intro', HOME_LIMITS.intro, false)
      checkImage(check, section.image, 'image', false)
      break
  }
  check.missing = [...new Set(check.missing)]
  check.problems = [...new Set(check.problems)]
  return check
}

export function sectionState(kind: SectionKind, section: unknown): SectionState {
  // The story CTA is never content (see above), so it cannot make a section "started".
  const content = isRecord(section) && kind === 'story' ? { ...section, cta: undefined } : section
  if (!isRecord(section) || !hasContent(content)) return { status: 'absent', missing: [], problems: [] }
  const { missing, problems } = inspect(kind, section)
  const status: SectionStatus = problems.length ? 'invalid' : missing.length ? 'incomplete' : 'complete'
  return { status, missing, problems }
}

/** Vietnamese names for missing parts, used in Studio warnings. */
export const SECTION_PARTS: Record<string, string> = {
  headline: 'tiêu đề',
  title: 'tiêu đề',
  body: 'nội dung',
  image: 'ảnh',
  stages: `ít nhất ${HOME_LIMITS.minStages} công đoạn`,
  stageTitle: 'tên của mỗi công đoạn',
  quote: 'câu trích dẫn',
}
