import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { NOINDEX, STUDIO_ROBOTS, isSiteIndexingEnabled, robotsHeaders, robotsTxt, siteRobots } from './indexing'

test('indexing is enabled only by the exact value "true"', () => {
  assert.equal(isSiteIndexingEnabled('true'), true)
  assert.equal(isSiteIndexingEnabled('  true\n'), true)
  for (const value of [undefined, '', ' ', 'false', 'TRUE', 'True', '1', 'yes', 'on', 'ture', 'true;']) {
    assert.equal(isSiteIndexingEnabled(value), false, `SITE_INDEXING=${JSON.stringify(value)} must stay noindex`)
  }
})

test('indexing disabled: pages noindex, robots.txt disallows everything', () => {
  assert.deepEqual(siteRobots(false), { index: false, follow: false })
  assert.deepEqual(robotsTxt(false), { rules: { userAgent: '*', disallow: '/' } })
})

test('indexing enabled: pages indexable, robots.txt allows crawling (including /studio, which carries noindex)', () => {
  assert.deepEqual(siteRobots(true), { index: true, follow: true })
  assert.deepEqual(robotsTxt(true), { rules: { userAgent: '*', allow: '/' } })
})

test('the Studio is always noindex', () => {
  assert.deepEqual(STUDIO_ROBOTS, NOINDEX)
  const layout = readFileSync(join(__dirname, '../../app/studio/layout.tsx'), 'utf8')
  assert.match(layout, /export const metadata: Metadata = \{ robots: STUDIO_ROBOTS \}/)
  assert.doesNotMatch(layout, /siteRobots|isSiteIndexingEnabled/, 'Studio robots must not depend on SITE_INDEXING')
})

test('defaults read SITE_INDEXING from the environment and fail closed', () => {
  const saved = process.env.SITE_INDEXING
  try {
    delete process.env.SITE_INDEXING
    assert.deepEqual(siteRobots(), NOINDEX)
    process.env.SITE_INDEXING = 'yes'
    assert.deepEqual(robotsTxt(), { rules: { userAgent: '*', disallow: '/' } })
    process.env.SITE_INDEXING = 'true'
    assert.deepEqual(siteRobots(), { index: true, follow: true })
  } finally {
    if (saved === undefined) delete process.env.SITE_INDEXING
    else process.env.SITE_INDEXING = saved
  }
})

test('only the root layout, the Studio layout and the preview noindex set robots metadata', () => {
  // Next.js merges metadata shallowly: a page-level `robots` would replace the
  // fail-closed policy for that route.
  const appDir = join(__dirname, '../../app')
  const allowed = new Set(['layout.tsx', 'robots.ts', 'studio/layout.tsx', '(site)/layout.tsx'])
  const offenders: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (/\.(t|j)sx?$/.test(name)) {
        const rel = relative(appDir, path)
        if (!allowed.has(rel) && /\brobots\b/.test(readFileSync(path, 'utf8'))) offenders.push(rel)
      }
    }
  }
  walk(appDir)
  assert.deepEqual(offenders, [])
  // The site layout may only make draft-preview renders noindex (PR 6).
  const site = readFileSync(join(appDir, '(site)/layout.tsx'), 'utf8')
  assert.equal((site.match(/\brobots:/g) ?? []).length, 1)
  assert.match(site, /return \(await getPreviewState\(\)\) === 'off' \? \{\} : \{ robots: NOINDEX \}/)
})

const noindexHeader = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]

test('X-Robots-Tag: disabled covers every response; /studio and /api are always covered', () => {
  const always = [
    { source: '/studio/:path*', headers: noindexHeader },
    { source: '/api/:path*', headers: noindexHeader },
  ]
  assert.deepEqual(robotsHeaders(false), [{ source: '/:path*', headers: noindexHeader }, ...always])
  assert.deepEqual(robotsHeaders(true), always)
  const saved = process.env.SITE_INDEXING
  try {
    process.env.SITE_INDEXING = 'yes'
    assert.equal(robotsHeaders()[0].source, '/:path*', 'an invalid value must keep the site-wide header')
  } finally {
    if (saved === undefined) delete process.env.SITE_INDEXING
    else process.env.SITE_INDEXING = saved
  }
})

test('next.config.ts takes its headers from robotsHeaders()', () => {
  const config = readFileSync(join(__dirname, '../../next.config.ts'), 'utf8')
  assert.match(config, /import \{ robotsHeaders \} from '\.\/lib\/site\/indexing'/)
  assert.match(config, /headers: async \(\) => robotsHeaders\(\)/)
})
