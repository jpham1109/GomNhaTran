/**
 * The signed preview session (PR 6).
 *
 * Next.js Draft Mode alone is not the authorization: its cookie is the same
 * for every visitor of a deployment and lasts until the browser closes. Draft
 * content is rendered only while this second cookie also holds a valid
 * session:
 *
 *  - value "v1.<expiry seconds>.<HMAC-SHA256 signature>", signed with a key
 *    derived from the read token (lib/preview/config.ts);
 *  - an absolute expiry one hour after entry, never extended, checked on the
 *    server on every request (the cookie's Max-Age is only a convenience);
 *  - the signature compared in constant time;
 *  - host-only (no Domain), HttpOnly, Secure in production, SameSite=Lax.
 *
 * Imported by server code and tests, so it uses no path aliases.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = 'gnt-preview-session'
export const SESSION_TTL_SECONDS = 60 * 60

const VERSION = 'v1'
const SESSION_PATTERN = /^v1\.(\d{1,12})\.([A-Za-z0-9_-]{43})$/

const sign = (key: Buffer, payload: string) => createHmac('sha256', key).update(payload).digest('base64url')

/** A new session value expiring SESSION_TTL_SECONDS after `nowMs`. */
export function createSession(key: Buffer, nowMs: number): { value: string; expires: number } {
  const expires = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS
  const payload = `${VERSION}.${expires}`
  return { value: `${payload}.${sign(key, payload)}`, expires }
}

/** Whether `value` is an unexpired session signed with `key`. */
export function verifySession(value: string | undefined, key: Buffer, nowMs: number): boolean {
  const match = typeof value === 'string' ? SESSION_PATTERN.exec(value) : null
  if (!match) return false
  const expires = Number(match[1])
  const now = Math.floor(nowMs / 1000)
  // Expired, or further ahead than any session this code issues.
  if (!(expires > now) || expires - now > SESSION_TTL_SECONDS) return false
  const expected = Buffer.from(sign(key, `${VERSION}.${match[1]}`))
  const actual = Buffer.from(match[2])
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Cookie options for the session (and for deleting it). */
export function sessionCookieOptions(production: boolean) {
  return {
    httpOnly: true,
    secure: production,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  }
}
