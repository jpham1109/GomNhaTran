// Draft preview state and the enable/exit routes: fail-closed decisions,
// fixed redirects, uncached responses, and source checks on the route
// handlers (their behaviour in a running server is verified separately; see
// docs/project/hosting.md). Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { previewSessionKey, type PreviewConfig } from './config'
import { createSession } from './session'
import { resolvePreviewState } from './state'
import { FAILURE_MESSAGE, PREVIEW_HOME, previewFailure, redirectHome } from './responses'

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
  for (const response of [ok, previewFailure(401), previewFailure(403), previewFailure(404)]) {
    assert.equal(response.headers.get('cache-control'), 'private, no-store, max-age=0')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  }
  for (const status of [401, 403, 404] as const) {
    const response = previewFailure(status)
    assert.equal(response.status, status)
    assert.equal(await response.text(), FAILURE_MESSAGE, 'the same message whatever failed')
  }
  assert.doesNotMatch(FAILURE_MESSAGE, /token|secret|bí mật/i)
})

const read = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8')
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

test('the enable route: POST only, checks in order, no destination from the request, nothing logged', () => {
  const source = code(read('app/api/draft-mode/enable/route.ts'))
  assert.deepEqual(source.match(/export async function (\w+)/g), ['export async function POST'])
  assert.doesNotMatch(source, /searchParams|nextUrl|redirect\(|console\.|Location/)
  const order = ['previewConfig()', 'isSameOriginRequest(request)', 'readSecretField(request)', 'validatePreviewSecret(', 'if (!valid)', '.enable()', 'cookies()).set(SESSION_COOKIE', 'redirectHome()']
  const positions = order.map((needle) => source.indexOf(needle))
  assert.ok(positions.every((p) => p >= 0), `all steps present: ${positions}`)
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, 'in this order')
  assert.equal((source.match(/\.enable\(\)/g) ?? []).length, 1)
  assert.doesNotMatch(source, /__prerender_bypass/, 'Draft Mode only through its documented API')
})

test('the exit route: same-origin POST only, clears Draft Mode and the session, fixed redirect', () => {
  const source = code(read('app/api/draft-mode/disable/route.ts'))
  assert.deepEqual(source.match(/export async function (\w+)/g), ['export async function POST'])
  assert.ok(source.indexOf('isSameOriginRequest(request)') < source.indexOf('.disable()'))
  assert.match(source, /cookies\(\)\)\.set\(SESSION_COOKIE, '', \{ \.\.\.sessionCookieOptions\([^)]*\), maxAge: 0 \}\)/)
  assert.doesNotMatch(source, /searchParams|nextUrl|redirect\(|console\.|__prerender_bypass/)
})

test('preview state reads cookies only after Draft Mode is known to be enabled', () => {
  const source = code(read('lib/preview/server.ts'))
  assert.match(source, /^\s*import 'server-only'/)
  const draft = source.indexOf('(await draftMode()).isEnabled')
  const early = source.indexOf("if (!draftModeEnabled) return 'off'")
  const cookie = source.indexOf('(await cookies())')
  assert.ok(draft >= 0 && draft < early && early < cookie, 'static renders never read cookies')
})

test('no preview module uses the shared-access secret or the stock next-sanity route', () => {
  for (const file of ['lib/preview/secret.ts', 'lib/preview/server.ts', 'lib/sanity/draftClient.ts', 'app/api/draft-mode/enable/route.ts']) {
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
