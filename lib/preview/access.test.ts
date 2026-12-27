// Draft preview access: configuration, signed sessions, the enable request and
// preview secrets. Everything fails closed. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isPreviewEnabled, previewConfig, previewSessionKey } from './config'
import { SESSION_TTL_SECONDS, createSession, sessionCookieOptions, verifySession } from './session'
import {
  SECRET_TTL,
  fetchSecretQuery,
  isFormMediaType,
  isSameOriginRequest,
  readSecretField,
  validatePreviewSecret,
  type SecretRecord,
} from './secret'

const ENV = { GNT_DRAFT_PREVIEW_ENABLED: 'true', SANITY_API_READ_TOKEN: 'test-token', NEXT_PUBLIC_SANITY_PROJECT_ID: 'p1' }

test('preview is enabled only by the exact switch value, with a token and a project ID', () => {
  assert.equal(isPreviewEnabled('true'), true)
  assert.equal(isPreviewEnabled(' true\n'), true)
  for (const value of [undefined, '', 'false', '1', 'yes', 'TRUE', 'True', 'true!']) assert.equal(isPreviewEnabled(value), false, String(value))
  assert.deepEqual(previewConfig(ENV), { projectId: 'p1', dataset: 'production', token: 'test-token' })
  assert.equal(previewConfig({ ...ENV, GNT_DRAFT_PREVIEW_ENABLED: undefined }), null)
  assert.equal(previewConfig({ ...ENV, GNT_DRAFT_PREVIEW_ENABLED: 'false' }), null)
  assert.equal(previewConfig({ ...ENV, SANITY_API_READ_TOKEN: undefined }), null)
  assert.equal(previewConfig({ ...ENV, SANITY_API_READ_TOKEN: '   ' }), null)
  assert.equal(previewConfig({ ...ENV, NEXT_PUBLIC_SANITY_PROJECT_ID: '' }), null)
  assert.equal(previewConfig({ ...ENV, NEXT_PUBLIC_SANITY_DATASET: 'staging' })?.dataset, 'staging')
  assert.equal(previewConfig({}), null)
})

const KEY = previewSessionKey({ token: 'test-token' })
const NOW = Date.parse('2027-01-10T08:00:00Z')

test('a session is valid for exactly one hour from entry, and never extended', () => {
  const { value, expires } = createSession(KEY, NOW)
  assert.equal(expires, NOW / 1000 + SESSION_TTL_SECONDS)
  assert.equal(SESSION_TTL_SECONDS, 3600)
  assert.equal(verifySession(value, KEY, NOW), true)
  assert.equal(verifySession(value, KEY, NOW + 3599_000), true)
  assert.equal(verifySession(value, KEY, NOW + 3600_000), false, 'absolute expiry')
  assert.equal(verifySession(value, KEY, NOW + 86_400_000), false)
})

test('tampered, foreign, malformed and far-future sessions are rejected', () => {
  const { value } = createSession(KEY, NOW)
  const [version, expires, signature] = value.split('.')
  assert.equal(verifySession(`${version}.${Number(expires) + 600}.${signature}`, KEY, NOW), false, 'extended expiry')
  const flipped = signature[0] === 'A' ? `B${signature.slice(1)}` : `A${signature.slice(1)}`
  assert.equal(verifySession(`${version}.${expires}.${flipped}`, KEY, NOW), false, 'altered signature')
  assert.equal(verifySession(value, previewSessionKey({ token: 'rotated-token' }), NOW), false, 'token rotation ends sessions')
  // A correctly signed value further ahead than any issued session.
  const future = createSession(KEY, NOW + 2 * 3600_000).value
  assert.equal(verifySession(future, KEY, NOW), false)
  for (const bad of [undefined, '', 'v1', 'v1..', `v2.${expires}.${signature}`, `${value}.x`, `v1.${expires}.${signature}=`, 'true', '1']) {
    assert.equal(verifySession(bad, KEY, NOW), false, String(bad))
  }
})

test('session cookies are host-only, HttpOnly, SameSite=Lax and Secure in production', () => {
  const production = sessionCookieOptions(true)
  assert.deepEqual(production, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 3600 })
  assert.equal('domain' in production, false)
  assert.equal(sessionCookieOptions(false).secure, false, 'http://localhost in development')
})

const ORIGIN = 'https://site.example'
const post = (headers: Record<string, string>, body = 'secret=abc', method = 'POST') =>
  new Request(`${ORIGIN}/api/draft-mode/enable`, { method, headers, body: method === 'POST' ? body : undefined })
const FORM = { 'content-type': 'application/x-www-form-urlencoded', origin: ORIGIN }

test('the enable request must be a same-origin POST', () => {
  assert.equal(isSameOriginRequest(post(FORM)), true)
  assert.equal(isSameOriginRequest(post({ ...FORM, 'sec-fetch-site': 'same-origin' })), true)
  assert.equal(isSameOriginRequest(post({ ...FORM, 'sec-fetch-site': 'cross-site' })), false)
  assert.equal(isSameOriginRequest(post({ ...FORM, 'sec-fetch-site': 'same-site' })), false)
  assert.equal(isSameOriginRequest(post({ 'content-type': FORM['content-type'] })), false, 'no Origin header')
  assert.equal(isSameOriginRequest(post({ ...FORM, origin: 'https://evil.example' })), false)
  assert.equal(isSameOriginRequest(post({ ...FORM, origin: 'http://site.example' })), false)
  assert.equal(isSameOriginRequest(post({ ...FORM, origin: 'https://site.example.evil.example' })), false)
  assert.equal(isSameOriginRequest(post({ ...FORM, origin: 'null' })), false)
  assert.equal(isSameOriginRequest(post(FORM, '', 'GET')), false)
})

test('the secret is read only from a small form body with exactly one value', async () => {
  assert.deepEqual(await readSecretField(post(FORM, 'secret=abc_DEF-123')), { ok: true, secret: 'abc_DEF-123' })
  assert.deepEqual(await readSecretField(post(FORM, 'secret=a&secret=b')), { ok: true, secret: null }, 'ambiguous')
  assert.deepEqual(await readSecretField(post(FORM, 'other=a')), { ok: true, secret: null })
  assert.deepEqual(await readSecretField(post(FORM, '')), { ok: true, secret: null })
  // A secret in the URL is ignored: only the body counts.
  const inUrl = new Request(`${ORIGIN}/api/draft-mode/enable?secret=abc`, { method: 'POST', headers: FORM, body: '' })
  assert.deepEqual(await readSecretField(inUrl), { ok: true, secret: null })
})

test('only URL-encoded forms (in UTF-8 if a charset is given) are accepted: 415 otherwise', async () => {
  for (const type of ['application/x-www-form-urlencoded', 'Application/X-WWW-Form-URLEncoded', 'application/x-www-form-urlencoded; charset=UTF-8', 'application/x-www-form-urlencoded;charset="utf-8"']) {
    assert.equal(isFormMediaType(type), true, type)
  }
  for (const type of [null, '', 'application/json', 'text/plain', 'multipart/form-data; boundary=x', 'application/x-www-form-urlencodedx', 'application/x-www-form-urlencoded; charset=iso-8859-1']) {
    assert.equal(isFormMediaType(type), false, String(type))
  }
  assert.deepEqual(await readSecretField(post({ ...FORM, 'content-type': 'application/json' }, '{"secret":"a"}')), { ok: false, status: 415 })
  assert.deepEqual(await readSecretField(post({ origin: ORIGIN }, 'secret=a')), { ok: false, status: 415 }, 'text/plain by default')
})

/** A streamed body: no Content-Length is sent. */
const streamed = (source: UnderlyingDefaultSource<Uint8Array>, headers: Record<string, string> = FORM) =>
  new Request(`${ORIGIN}/api/draft-mode/enable`, { method: 'POST', headers, body: new ReadableStream(source), duplex: 'half' } as RequestInit)
const bytes = (text: string) => new TextEncoder().encode(text)

test('the 1 KB limit applies to the bytes actually read, with or without Content-Length', async () => {
  assert.deepEqual(await readSecretField(post(FORM, `secret=${'a'.repeat(2000)}`)), { ok: false, status: 413 }, 'oversized')
  assert.deepEqual(await readSecretField(post({ ...FORM, 'content-length': '5000' }, 'secret=abc')), { ok: false, status: 413 }, 'declared oversized')

  // No Content-Length: an endless stream is cut off just past the limit.
  let pulled = 0
  let cancelled = false
  const endless = streamed({
    pull(controller) {
      pulled += 1
      controller.enqueue(bytes('a'.repeat(100)))
    },
    cancel() {
      cancelled = true
    },
  })
  assert.equal(endless.headers.get('content-length'), null)
  assert.deepEqual(await readSecretField(endless), { ok: false, status: 413 })
  assert.ok(pulled <= 12, `stopped reading after ${pulled} chunks`)
  assert.equal(cancelled, true, 'the rest of the body is not read')

  // A small streamed body without Content-Length is fine.
  const small = streamed({
    start(controller) {
      controller.enqueue(bytes('secret=abc'))
      controller.enqueue(bytes('_DEF'))
      controller.close()
    },
  })
  assert.deepEqual(await readSecretField(small), { ok: true, secret: 'abc_DEF' })

  // Exactly at the limit is accepted; one byte more is not.
  const at = `secret=${'a'.repeat(1024 - 'secret='.length)}`
  assert.equal((await readSecretField(post(FORM, at))).ok, true)
  assert.deepEqual(await readSecretField(post(FORM, `${at}a`)), { ok: false, status: 413 })
})

test('unreadable bodies, invalid Content-Length and invalid UTF-8 are refused with 400', async () => {
  const failing = streamed({
    start(controller) {
      controller.enqueue(bytes('secret='))
      controller.error(new Error('connection reset'))
    },
  })
  assert.deepEqual(await readSecretField(failing), { ok: false, status: 400 })
  for (const length of ['abc', '-1', '1e3', '12 34']) {
    const request = new Request(`${ORIGIN}/api/draft-mode/enable`, { method: 'POST', headers: FORM, body: 'secret=abc' })
    // Request normally fixes Content-Length; model a client that sent a bad one.
    const headers = new Headers(request.headers)
    headers.set('content-length', length)
    assert.deepEqual(await readSecretField({ headers, body: request.body } as Request), { ok: false, status: 400 }, length)
  }
  const invalidUtf8 = streamed({
    start(controller) {
      controller.enqueue(new Uint8Array([0x73, 0x65, 0x63, 0x72, 0x65, 0x74, 0x3d, 0xff, 0xfe]))
      controller.close()
    },
  })
  assert.deepEqual(await readSecretField(invalidUtf8), { ok: false, status: 400 })
  const consumed = post(FORM, 'secret=abc')
  await consumed.text()
  assert.deepEqual(await readSecretField(consumed), { ok: false, status: 400 }, 'already read')
})

const SECRET = 'MDAxMTIyMzM0NDU1NjY3Nzg4OTlhYWJiY2NkZGVlZmY'
const record = (overrides: SecretRecord = {}): SecretRecord => ({
  _id: 'drafts.0b5a0c9e-1111-4222-8333-944445555666',
  _updatedAt: new Date(NOW - 60_000).toISOString(),
  secret: SECRET,
  studioUrl: `${ORIGIN}/studio`,
  ...overrides,
})
const check = (secret: unknown, found: SecretRecord | null | Error, nowMs = NOW) =>
  validatePreviewSecret(secret, async () => {
    if (found instanceof Error) throw found
    return found
  }, { origin: ORIGIN, nowMs })

test('a recent personal secret for a Studio on this origin is valid', async () => {
  assert.equal(await check(SECRET, record()), true)
  assert.equal(await check(SECRET, record({ studioUrl: `${ORIGIN}/studio/structure/homePage` })), true)
})

test('missing, malformed, unknown, mismatched and expired secrets are rejected', async () => {
  for (const secret of [undefined, null, '', '   ', 'short', 'has space in it here', 'a/b+c=d'.repeat(4), 'x'.repeat(200), 42]) {
    assert.equal(await check(secret, record()), false, String(secret))
  }
  assert.equal(await check(SECRET, null), false, 'no such secret')
  assert.equal(await check(SECRET, new Error('401 Unauthorized')), false, 'lookup failure (e.g. revoked token)')
  assert.equal(await check(SECRET, record({ secret: `${SECRET.slice(0, -1)}A` })), false)
  assert.equal(await check(SECRET, record({ secret: undefined })), false)
  assert.equal(await check(SECRET, record({ _updatedAt: new Date(NOW - SECRET_TTL * 1000).toISOString() })), false, 'one hour old')
  assert.equal(await check(SECRET, record({ _updatedAt: new Date(NOW + 10 * 60_000).toISOString() })), false, 'from the future')
  assert.equal(await check(SECRET, record({ _updatedAt: 'yesterday' })), false)
  assert.equal(SECRET_TTL, 3600)
})

test('the secret must be a draft (non-public) document for a Studio on this exact origin', async () => {
  assert.equal(await check(SECRET, record({ _id: 'sanity-preview-url-secret.share-access' })), false, 'shared-access singleton')
  assert.equal(await check(SECRET, record({ _id: '0b5a0c9e-1111' })), false, 'published (public) document')
  for (const studioUrl of ['https://evil.example/studio', 'http://site.example/studio', 'https://site.example:8443/studio', '/studio', null]) {
    assert.equal(await check(SECRET, record({ studioUrl })), false, String(studioUrl))
  }
})

test('only the personal-secret query is used: shared-access secrets are never looked up', () => {
  assert.match(fetchSecretQuery, /_type == "sanity\.previewUrlSecret"/)
  assert.match(fetchSecretQuery, /dateTime\(now\(\)\) - 3600/)
  assert.doesNotMatch(fetchSecretQuery, /share-access|previewUrlShareAccess/)
  const source = readFileSync(join(__dirname, 'secret.ts'), 'utf8')
  assert.doesNotMatch(source, /fetchSharedAccess|toggle-preview-access-sharing|validatePreviewUrl|defineEnableDraftMode/)
})
