// Draft preview state and the enable/exit routes: fail-closed decisions,
// fixed redirects, uncached responses, and source checks on the route
// handlers (their behaviour in a running server is verified separately; see
// docs/project/hosting.md). Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { previewSessionKey, type PreviewConfig } from './config'
import { createSession, verifySession } from './session'
import { resolvePreviewState } from './state'
import { FAILURE_MESSAGE, PREVIEW_HOME, previewFailure, redirectHome } from './responses'
import { enablePreview, exitPreview, type EnableDeps } from './handlers'
import type { SecretRecord } from './secret'

const config: PreviewConfig = { projectId: 'p', dataset: 'production', token: 'test-token' }
const NOW = Date.parse('2027-01-10T08:00:00Z')
const session = createSession(previewSessionKey(config), NOW).value

test('drafts render only with Draft Mode, configuration and a valid session together', () => {
  const state = (over: Partial<Parameters<typeof resolvePreviewState>[0]>) =>
    resolvePreviewState({ draftModeEnabled: true, config, session, nowMs: NOW, ...over })
  assert.equal(state({}), 'active')
  assert.equal(state({ draftModeEnabled: false }), 'off', 'ordinary visitors')
  assert.equal(state({ draftModeEnabled: false, session: undefined }), 'off')
  assert.equal(state({ config: null }), 'ended', 'switched off or token removed')
  assert.equal(state({ session: undefined }), 'ended', 'Draft Mode cookie alone is not enough')
  assert.equal(state({ session: 'v1.9999999999.forged' }), 'ended')
  assert.equal(state({ nowMs: NOW + 3600_000 }), 'ended', 'one hour, absolute')
  assert.equal(state({ config: { ...config, token: 'rotated' } }), 'ended', 'token rotation')
})

test('route responses: fixed 303 to /, generic failures, never cached, no referrer', async () => {
  const ok = redirectHome()
  assert.equal(ok.status, 303)
  assert.equal(ok.headers.get('location'), '/')
  assert.equal(PREVIEW_HOME, '/')
  const statuses = [400, 401, 403, 404, 413, 415, 500] as const
  for (const response of [ok, ...statuses.map((status) => previewFailure(status))]) {
    assert.equal(response.headers.get('cache-control'), 'private, no-store, max-age=0')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  }
  for (const status of statuses) {
    const response = previewFailure(status)
    assert.equal(response.status, status)
    assert.equal(await response.text(), FAILURE_MESSAGE, 'the same message whatever failed')
  }
  assert.doesNotMatch(FAILURE_MESSAGE, /token|secret|bí mật/i)
})

// The enable and exit logic, with Draft Mode, cookies and the draft client
// replaced by recorders.
const ORIGIN = 'https://site.example'
const SECRET = 'MDAxMTIyMzM0NDU1NjY3Nzg4OTlhYWJiY2NkZGVlZmY'
const validRecord: SecretRecord = {
  _id: 'drafts.0b5a0c9e-1111-4222-8333-944445555666',
  _updatedAt: new Date(NOW - 60_000).toISOString(),
  secret: SECRET,
  studioUrl: `${ORIGIN}/studio`,
}
const formPost = (body = `secret=${SECRET}`, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/draft-mode/enable`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: ORIGIN, ...headers },
    body,
  })

function harness(over: Partial<EnableDeps> = {}, { failSetSession = false } = {}) {
  const events: string[] = []
  const cookies = new Map<string, string>()
  const deps: EnableDeps = {
    config: () => config,
    secretLookup: () => async () => validRecord,
    draftMode: async () => ({
      enable: () => {
        events.push('enable')
        cookies.set('__prerender_bypass', 'on')
      },
      disable: () => {
        events.push('disable')
        cookies.delete('__prerender_bypass')
      },
    }),
    setSession: async (value) => {
      events.push('setSession')
      if (failSetSession) throw new Error('cookie store unavailable')
      cookies.set('session', value)
    },
    clearSession: async () => {
      events.push('clearSession')
      cookies.delete('session')
    },
    nowMs: () => NOW,
    ...over,
  }
  return { deps, events, cookies }
}

async function expectFailure(response: Response, status: number) {
  assert.equal(response.status, status)
  assert.equal(response.headers.get('cache-control'), 'private, no-store, max-age=0')
  assert.equal(response.headers.get('location'), null)
  assert.equal(await response.text(), FAILURE_MESSAGE)
}

test('enable: a valid secret enables Draft Mode, sets a signed session and redirects to /', async () => {
  const { deps, events, cookies } = harness()
  const response = await enablePreview(formPost(), deps)
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), '/')
  assert.deepEqual(events, ['enable', 'setSession'])
  assert.equal(verifySession(cookies.get('session'), previewSessionKey(config), NOW), true)
})

test('enable: refusals set no cookie and never reach Draft Mode', async () => {
  const cases: [string, Partial<EnableDeps>, Request, number][] = [
    ['preview off', { config: () => null }, formPost(), 404],
    ['cross-origin', {}, formPost(undefined, { origin: 'https://evil.example' }), 403],
    ['JSON body', {}, formPost(JSON.stringify({ secret: SECRET }), { 'content-type': 'application/json' }), 415],
    ['oversized body', {}, formPost(`secret=${'a'.repeat(5000)}`), 413],
    ['no secret', {}, formPost('other=1'), 401],
    ['unknown secret', { secretLookup: () => async () => null }, formPost(), 401],
    ['lookup failure (revoked token)', { secretLookup: () => async () => { throw new Error('401 Unauthorized') } }, formPost(), 401],
  ]
  for (const [name, over, request, status] of cases) {
    const { deps, events, cookies } = harness(over)
    await expectFailure(await enablePreview(request, deps), status)
    assert.deepEqual(events, [], name)
    assert.equal(cookies.size, 0, name)
  }
})

test('enable: unexpected failures are a generic 500 that leaves no authorization cookie', async () => {
  const boom = () => {
    throw new Error(`failure mentioning ${config.token}`)
  }
  const cases: [string, Partial<EnableDeps>][] = [
    ['configuration', { config: boom }],
    ['draft client initialization', { secretLookup: boom }],
    ['Draft Mode unavailable', { draftMode: async () => boom() }],
    ['clock', { nowMs: boom }],
  ]
  for (const [name, over] of cases) {
    const { deps, events, cookies } = harness(over)
    await expectFailure(await enablePreview(formPost(), deps), 500)
    assert.equal(events.includes('enable'), false, name)
    assert.equal(cookies.size, 0, name)
  }

  // The session cookie cannot be set after Draft Mode was enabled: undone.
  const { deps, events, cookies } = harness({}, { failSetSession: true })
  await expectFailure(await enablePreview(formPost(), deps), 500)
  assert.deepEqual(events, ['enable', 'setSession', 'disable', 'clearSession'])
  assert.equal(cookies.size, 0)
})

test('enable: an unreadable body is a controlled 400, not an exception', async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.error(new Error('connection reset'))
    },
  })
  const request = new Request(`${ORIGIN}/api/draft-mode/enable`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: ORIGIN },
    body,
    duplex: 'half',
  } as RequestInit)
  const { deps, events, cookies } = harness()
  await expectFailure(await enablePreview(request, deps), 400)
  assert.deepEqual(events, [])
  assert.equal(cookies.size, 0)
})

test('exit: same-origin only; clears Draft Mode and the session; failures are a generic 500', async () => {
  const ok = harness()
  const response = await exitPreview(formPost(''), ok.deps)
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), '/')
  assert.deepEqual(ok.events, ['disable', 'clearSession'])

  const crossSite = harness()
  await expectFailure(await exitPreview(formPost('', { origin: 'https://evil.example' }), crossSite.deps), 403)
  assert.deepEqual(crossSite.events, [])

  const failing = harness({ draftMode: async () => { throw new Error('unavailable') } })
  await expectFailure(await exitPreview(formPost(''), failing.deps), 500)
})

const read = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8')
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

test('the routes only wire Next.js and the draft client to the handlers; nothing logged', () => {
  for (const file of ['app/api/draft-mode/enable/route.ts', 'app/api/draft-mode/disable/route.ts']) {
    const source = code(read(file))
    assert.deepEqual(source.match(/export async function (\w+)/g), ['export async function POST'], file)
    assert.doesNotMatch(source, /searchParams|nextUrl|redirect\(|console\.|Location|__prerender_bypass/, file)
    assert.match(source, /return (enablePreview|exitPreview)\(request, \{/, file)
  }
  const enable = code(read('app/api/draft-mode/enable/route.ts'))
  assert.match(enable, /secretLookup: \(config\) => secretLookup\(createDraftClient\(config\)\)/, 'client created inside the handler\'s error handling')
  assert.match(enable, /cookies\(\)\)\.set\(SESSION_COOKIE, '', \{ \.\.\.cookieOptions\(\), maxAge: 0 \}\)/)
  const handlers = code(read('lib/preview/handlers.ts'))
  assert.doesNotMatch(handlers, /console\.|__prerender_bypass|searchParams|nextUrl/)
  assert.equal((handlers.match(/\.enable\(\)/g) ?? []).length, 1)
})

test('draft reads build their client inside the page\'s error handling', () => {
  const page = code(read('app/(site)/page.tsx'))
  const body = page.slice(page.indexOf('async function readDraftHomepage'))
  assert.ok(body.indexOf('try {') < body.indexOf('getDraftHomepageReader()'), 'reader created inside try')
  assert.match(body, /console\.error\('\[preview\] [^']*'\)/, 'a fixed message only, no error object')
})

test('preview state reads cookies only after Draft Mode is known to be enabled', () => {
  const source = code(read('lib/preview/server.ts'))
  assert.match(source, /^\s*import 'server-only'/)
  const draft = source.indexOf('(await draftMode()).isEnabled')
  const early = source.indexOf("if (!draftModeEnabled) return 'off'")
  const cookie = source.indexOf('(await cookies())')
  assert.ok(draft >= 0 && draft < early && early < cookie, 'static renders never read cookies')
  assert.match(source, /catch \{\s*return 'ended'/, 'an unexpected failure fails closed')
})

test('no preview module uses the shared-access secret or the stock next-sanity route', () => {
  for (const file of ['lib/preview/secret.ts', 'lib/preview/server.ts', 'lib/preview/handlers.ts', 'lib/sanity/draftClient.ts', 'app/api/draft-mode/enable/route.ts']) {
    assert.doesNotMatch(read(file), /fetchSharedAccess|toggle-preview-access-sharing|validatePreviewUrl|defineEnableDraftMode|vercel-protection-bypass/, file)
  }
})

test('the preview indicator says what is previewed, that it spans tabs, and how to exit', async () => {
  const { createElement } = await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { default: PreviewBanner } = await import('../../components/PreviewBanner')
  const active = renderToStaticMarkup(createElement(PreviewBanner, { state: 'active' }))
  assert.match(active, /lang="vi"/)
  assert.match(active, /Đang xem trước bản nháp/)
  assert.match(active, /Chỉ Trang chủ và thông tin Cửa hàng hiển thị bản nháp/)
  assert.match(active, /mọi thẻ của trình duyệt này/)
  assert.match(active, /một giờ/)
  assert.match(active, /<form[^>]* action="\/api\/draft-mode\/disable" method="post"><button type="submit"[^>]*>Thoát xem trước<\/button><\/form>/)
  const ended = renderToStaticMarkup(createElement(PreviewBanner, { state: 'ended' }))
  assert.match(ended, /Phiên xem trước đã kết thúc/)
  assert.match(ended, /nội dung đã xuất bản/)
  assert.match(ended, /Thoát xem trước/)
  assert.doesNotMatch(ended, /Đang xem trước bản nháp/)
})
