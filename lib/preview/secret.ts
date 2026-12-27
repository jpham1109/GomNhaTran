/**
 * Preview entry: checks on the enable request and its preview secret (PR 6).
 *
 * The Studio's preview action (sanity/previewAction.tsx) creates a personal
 * preview secret with the editor's own Studio session, a draft system document
 * of type `sanity.previewUrlSecret`, and POSTs it to /api/draft-mode/enable
 * in the request body, never in the URL. Two independent checks must pass:
 *
 *  1. The request: a same-origin form POST (Origin header equal to the site's
 *     own origin; Sec-Fetch-Site "same-origin" when the browser sends it),
 *     with a URL-encoded form body of at most 1 KB (bytes actually read)
 *     holding exactly one `secret`.
 *  2. The secret: a well-formed value that matches a personal secret created
 *     less than SECRET_TTL (one hour) ago, for a Studio on this same origin.
 *     It is a short-lived bearer credential, not single-use: anyone holding it
 *     may enter preview until it expires. The shared-access ("share preview")
 *     secret is never queried, so a shared link cannot authorize preview.
 *
 * Neither the existence of a draft nor any URL parameter authorizes anything.
 *
 * Imported by server code and tests, so it uses no path aliases.
 */

import { timingSafeEqual } from 'node:crypto'
import { SECRET_TTL, fetchSecretQuery } from '@sanity/preview-url-secret/constants'

export { SECRET_TTL, fetchSecretQuery }

/** Generated secrets are 44 base64url characters; allow some headroom. */
const SECRET_PATTERN = /^[A-Za-z0-9_-]{16,128}$/
const MAX_BODY_BYTES = 1024
/** Tolerated clock difference between Sanity and this server. */
const CLOCK_SKEW_SECONDS = 60

/** Whether the request is a same-origin browser POST from this site. */
export function isSameOriginRequest(request: Request): boolean {
  if (request.method !== 'POST') return false
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) return false
  const site = request.headers.get('sec-fetch-site')
  return site === null || site === 'same-origin'
}

export type SecretField = { ok: true; secret: string | null } | { ok: false; status: 400 | 413 | 415 }

/** Whether a Content-Type header is a URL-encoded form, in UTF-8 if a charset is given. */
export function isFormMediaType(header: string | null): boolean {
  if (!header) return false
  const [essence, ...params] = header.split(';').map((part) => part.trim().toLowerCase())
  if (essence !== 'application/x-www-form-urlencoded') return false
  return params.every((param) => !param.startsWith('charset=') || /^charset="?utf-8"?$/.test(param))
}

/**
 * The bytes of the request body, or null when it holds more than `limit`
 * bytes. Counts what is actually read, whatever Content-Length says (or when
 * it is absent), and stops reading as soon as the limit is passed. Throws if
 * the body cannot be read.
 */
async function readBodyBytes(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0)
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

/**
 * The `secret` field of a small URL-encoded form body. Refuses another media
 * type (415), a body over MAX_BODY_BYTES as declared or as actually read (413),
 * and an invalid Content-Length, an unreadable body or one that is not UTF-8
 * (400). `secret` is null unless the form holds exactly one.
 */
export async function readSecretField(request: Request): Promise<SecretField> {
  if (!isFormMediaType(request.headers.get('content-type'))) return { ok: false, status: 415 }
  const declared = request.headers.get('content-length')
  if (declared !== null) {
    if (!/^\d{1,15}$/.test(declared.trim())) return { ok: false, status: 400 }
    if (Number(declared) > MAX_BODY_BYTES) return { ok: false, status: 413 }
  }
  let text: string
  try {
    const bytes = await readBodyBytes(request, MAX_BODY_BYTES)
    if (!bytes) return { ok: false, status: 413 }
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return { ok: false, status: 400 }
  }
  const values = new URLSearchParams(text).getAll('secret')
  return { ok: true, secret: values.length === 1 ? values[0] : null }
}

/** The fields fetchSecretQuery projects. */
export type SecretRecord = { _id?: unknown; _updatedAt?: unknown; secret?: unknown; studioUrl?: unknown }

const sameString = (a: string, b: string) => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function sameOrigin(url: unknown, origin: string): boolean {
  if (typeof url !== 'string') return false
  try {
    return new URL(url).origin === origin
  } catch {
    return false
  }
}

/**
 * Whether `secret` is a valid personal preview secret. `lookup` runs
 * fetchSecretQuery (uncached, with the read token); a lookup error counts as
 * invalid. Expiry is enforced by the query and again here.
 */
export async function validatePreviewSecret(
  secret: unknown,
  lookup: (secret: string) => Promise<SecretRecord | null>,
  { origin, nowMs }: { origin: string; nowMs: number },
): Promise<boolean> {
  if (typeof secret !== 'string' || !SECRET_PATTERN.test(secret)) return false
  let record: SecretRecord | null
  try {
    record = await lookup(secret)
  } catch {
    return false
  }
  if (!record || typeof record.secret !== 'string' || typeof record._updatedAt !== 'string') return false
  // Personal secrets are drafts, which only token-holders can read.
  if (typeof record._id !== 'string' || !record._id.startsWith('drafts.')) return false
  if (!sameString(record.secret, secret)) return false
  const updated = Date.parse(record._updatedAt)
  if (Number.isNaN(updated)) return false
  const age = (nowMs - updated) / 1000
  if (age >= SECRET_TTL || age < -CLOCK_SKEW_SECONDS) return false
  return sameOrigin(record.studioUrl, origin)
}
