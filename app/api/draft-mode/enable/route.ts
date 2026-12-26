/**
 * Preview entry (PR 6): POST only, from the Studio's preview action
 * (sanity/previewAction.tsx). Fails closed, in this order:
 *
 *  1. preview configured (GNT_DRAFT_PREVIEW_ENABLED, token): otherwise 404;
 *  2. a same-origin POST: otherwise 403;
 *  3. a valid personal preview secret from the form body: otherwise 401.
 *
 * Then Next.js Draft Mode is enabled (its documented API and cookie), a signed
 * one-hour session cookie is set, and the browser is sent to `/`. Nothing is
 * logged; other methods get 405 from Next.js. Always noindex (/api).
 */

import { cookies, draftMode } from 'next/headers'
import { previewConfig, previewSessionKey } from '@/lib/preview/config'
import { isSameOriginRequest, readSecretField, validatePreviewSecret } from '@/lib/preview/secret'
import { SESSION_COOKIE, createSession, sessionCookieOptions } from '@/lib/preview/session'
import { previewFailure, redirectHome } from '@/lib/preview/responses'
import { createDraftClient, secretLookup } from '@/lib/sanity/draftClient'

export const dynamic = 'force-dynamic'

export async function POST(request: Request): Promise<Response> {
  const config = previewConfig()
  if (!config) return previewFailure(404)
  if (!isSameOriginRequest(request)) return previewFailure(403)

  const secret = await readSecretField(request)
  const valid = await validatePreviewSecret(secret, secretLookup(createDraftClient(config)), {
    origin: new URL(request.url).origin,
    nowMs: Date.now(),
  })
  if (!valid) return previewFailure(401)

  ;(await draftMode()).enable()
  const session = createSession(previewSessionKey(config), Date.now())
  ;(await cookies()).set(SESSION_COOKIE, session.value, sessionCookieOptions(process.env.NODE_ENV === 'production'))
  return redirectHome()
}
