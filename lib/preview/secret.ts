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
 *     with a small form body holding exactly one `secret`.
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

/** The single `secret` field of a small URL-encoded form body, or null. */
export async function readSecretField(request: Request): Promise<string | null> {
  const type = request.headers.get('content-type') ?? ''
  if (!type.toLowerCase().startsWith('application/x-www-form-urlencoded')) return null
  const declared = Number(request.headers.get('content-length') ?? '0')
  if (declared > MAX_BODY_BYTES) return null
  const body = await request.text()
  if (body.length > MAX_BODY_BYTES) return null
  const values = new URLSearchParams(body).getAll('secret')
  return values.length === 1 ? values[0] : null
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
