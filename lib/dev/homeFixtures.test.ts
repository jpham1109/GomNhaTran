// Homepage development fixtures: each one shows what its name says, through
// the real section states, and none can reach a production build.
// Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sectionState, type SectionKind } from '../home/sections'
import { resolveHomepage, type HomepageView } from '../home/homepage'
import { vietnamDate } from '../stores/openingHours'
import { HOME_LIMITS } from '../home/sections'
import { CTA_LABEL_MAX } from '../links/cta'
import { HOME_FIXTURES, LONG, getHomeFixture } from './homeFixtures'

const defaults: { stores: string | null; contact: string | null; locations: string | null } = { stores: null, contact: null, locations: null }

function fixture(name: string, options: Partial<typeof defaults> = {}) {
  const data = getHomeFixture(name, { ...defaults, ...options })
  assert.ok(data, name)
  return data
}

function states(name: string) {
  const { page } = fixture(name)
  const sections: [SectionKind, unknown][] = [
    ['hero', page?.hero],
    ['story', page?.aboutTeaser],
    ['craft', page?.craftProcess],
    ['brandStatement', page?.brandStatement],
    ['stores', page?.storesSection],
  ]
  return Object.fromEntries(sections.map(([kind, value]) => [kind, sectionState(kind, value).status]))
}

function view(name: string, options: Partial<typeof defaults> = {}): HomepageView {
  const data = fixture(name, options)
  return resolveHomepage(data.page, { availability: data.availability, stores: data.stores, locationsSource: data.locationsSource, today: vietnamDate() })
}

const cms = (v: HomepageView) => (assert.equal(v.mode, 'cms'), v as Extract<HomepageView, { mode: 'cms' }>)

test('document fixtures have the section states their names describe', () => {
  const all = (status: string) => ({ hero: 'complete', story: status, craft: status, brandStatement: status, stores: status })
  assert.equal(fixture('missing').page, null)
  assert.equal(states('hero-incomplete').hero, 'incomplete')
  assert.equal(states('hero-invalid').hero, 'invalid')
  assert.deepEqual(states('hero-only'), { hero: 'complete', story: 'absent', craft: 'absent', brandStatement: 'absent', stores: 'absent' })
  assert.deepEqual(states('complete'), all('complete'))
  assert.deepEqual(states('optional-incomplete'), all('incomplete'))
  assert.deepEqual(states('optional-invalid'), all('invalid'))
  for (const name of ['images-none', 'images-mixed', 'long-vi']) assert.deepEqual(states(name), all('complete'), name)
  for (const name of ['cta-hidden', 'cta-unsafe', 'cta-external', 'cta-contact', 'hero-light', 'hero-dark', 'hero-busy']) {
    assert.equal(states(name).hero, 'complete', name)
  }
})

test('the fallback, sparse and complete fixtures resolve as expected', () => {
  for (const name of ['missing', 'hero-incomplete', 'hero-invalid']) assert.deepEqual(view(name), { mode: 'fallback' }, name)
  const sparse = cms(view('optional-incomplete'))
  assert.deepEqual([sparse.story, sparse.craft, sparse.statement, sparse.stores], [null, null, null, null])
  const full = cms(view('complete'))
  assert.ok(full.story && full.craft && full.statement && full.stores)
  assert.equal(full.statement.quote, 'Câu trích dẫn ví dụ: gốm giữ lại ký ức của bàn tay.', 'typed quotation marks removed')
})

test('image fixtures cover text-only and mixed craft cards and a missing detail image', () => {
  const none = cms(view('images-none'))
  assert.equal(none.craft?.stageImages, false)
  assert.equal(none.story?.detailImage, null)
  assert.equal(none.stores?.image, null)
  const mixed = cms(view('images-mixed'))
  assert.equal(mixed.craft?.stageImages, true)
  assert.deepEqual(mixed.craft?.stages.map((s) => Boolean(s.image)), [true, false, true, true, false])
})

test('CTA fixtures: only safe, linkable CTAs render', () => {
  assert.equal(cms(view('cta-hidden')).hero.cta, null)
  assert.equal(cms(view('cta-unsafe')).hero.cta, null)
  assert.equal(cms(view('cta-external')).hero.cta?.link.href, 'https://example.com/instagram')
  assert.ok(cms(view('cta-contact')).hero.cta)
  assert.equal(cms(view('cta-contact', { contact: 'off' })).hero.cta, null, 'Contact unpublished')
})

test('long Vietnamese content is at the limits: 8 stages, long text, still complete', () => {
  const long = cms(view('long-vi'))
  assert.equal(long.craft?.stages.length, 8)
  const limits: [keyof typeof LONG, number][] = [
    ['eyebrow', HOME_LIMITS.eyebrow], ['headline', HOME_LIMITS.heroHeadline], ['subheadline', HOME_LIMITS.heroSubheadline],
    ['title', HOME_LIMITS.title], ['intro', HOME_LIMITS.intro], ['stageTitle', HOME_LIMITS.stageTitle],
    ['stageBody', HOME_LIMITS.stageBody], ['quote', HOME_LIMITS.quote], ['attribution', HOME_LIMITS.attribution],
    ['cta', CTA_LABEL_MAX], ['storyBody', HOME_LIMITS.storyBody],
  ]
  for (const [key, max] of limits) {
    assert.ok(LONG[key].length <= max && LONG[key].length >= max * 0.75, `${key}: ${LONG[key].length} of ${max}`)
  }
  assert.ok(long.hero.cta, 'a 30-character label still renders')
})

test('store sets: none, one, many; hidden and unconfirmed stores never appear', () => {
  assert.equal(cms(view('complete', { stores: 'none' })).stores, null)
  assert.equal(cms(view('complete', { stores: 'one' })).stores?.groups.flatMap((g) => g.stores).length, 1)
  const rows = cms(view('complete', { stores: 'many' })).stores!.groups.flatMap((g) => g.stores)
  assert.equal(rows.length, 7)
  assert.ok(rows.every((r) => !/không được hiển thị/i.test(r.name)), 'hidden and unconfirmed records are filtered')
  const by = (slug: string) => rows.find((r) => r.id.endsWith(slug))!
  assert.deepEqual(by('daily').visit.regularHours, [{ days: 'Every day', hours: ['8:00 – 18:00'] }])
  assert.equal(by('intervals').visit.exceptions[0].label, 'Changed hours')
  assert.equal(by('intervals').visit.regularHoursLabelled, true)
  assert.equal(by('closure').visit.closedToday, true)
  assert.equal(by('unconfirmed-hours').visit.regularHours, null)
  assert.equal(by('appointment').visit.statusLabel, 'By appointment only')
  assert.equal(by('private').visit.statusLabel, 'Not open to visitors')
  assert.equal(by('private').place, 'Khu ví dụ, Hà Nội', 'area label, never the address')
})

test('contact=off removes every store link and the stores button; locations=stores previews section links', () => {
  const off = cms(view('complete', { contact: 'off' })).stores!
  assert.equal(off.ctaHref, null)
  assert.ok(off.groups.flatMap((g) => g.stores).every((r) => r.href === null))
  const after = cms(view('complete', { locations: 'stores' })).stores!
  assert.equal(after.groups[0].stores[0].href, '/contact#store-vi-du-a')
})

test('unknown fixture names fall through to the real data', () => {
  assert.equal(getHomeFixture('nope', defaults), null)
  assert.equal(getHomeFixture('__proto__', defaults), null)
  assert.ok(HOME_FIXTURES.includes('complete'))
})

test('fixtures are reachable only outside production, through a guarded dynamic import', () => {
  const page = readFileSync(join(__dirname, '../../app/(site)/page.tsx'), 'utf8')
  assert.doesNotMatch(page, /^import[^\n]*lib\/dev\//m, 'no static import of development fixtures')
  const guarded = /if \(process\.env\.NODE_ENV !== 'production' && fixture\) \{\s*const \{ getHomeFixture \} = await import\('@\/lib\/dev\/homeFixtures'\)/
  assert.match(page, guarded)
  assert.equal((page.match(/lib\/dev\/homeFixtures/g) ?? []).length, 2, 'the guarded import and its comment only')
  // searchParams are read only outside production, so the route stays static.
  assert.match(page, /if \(process\.env\.NODE_ENV === 'production'\) return NO_FIXTURE\s*const params = await searchParams/)
  assert.equal((page.match(/await searchParams/g) ?? []).length, 1)
})
