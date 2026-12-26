/**
 * Preview exit (PR 6): POST only, from the preview indicator's exit button.
 * Same-origin requests only (403 otherwise), so another site cannot end or
 * otherwise interfere with a session. Works whether or not preview is still
 * configured, so an editor can always leave. Disables Next.js Draft Mode,
 * expires the session cookie and returns to the published `/`.
 */

import { cookies, draftMode } from 'next/headers'
import { isSameOriginRequest } from '@/lib/preview/secret'
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/preview/session'
import { previewFailure, redirectHome } from '@/lib/preview/responses'

export const dynamic = 'force-dynamic'

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return previewFailure(403)
  ;(await draftMode()).disable()
  ;(await cookies()).set(SESSION_COOKIE, '', { ...sessionCookieOptions(process.env.NODE_ENV === 'production'), maxAge: 0 })
  return redirectHome()
}
