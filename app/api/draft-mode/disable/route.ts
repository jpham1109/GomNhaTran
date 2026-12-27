/**
 * Preview exit (PR 6): POST only, from the preview indicator's exit button.
 * Same-origin requests only (403 otherwise), so another site cannot end or
 * otherwise interfere with a session. Works whether or not preview is still
 * configured, so an editor can always leave. Disables Next.js Draft Mode,
 * expires the session cookie and returns to the published `/`; an unexpected
 * failure is a generic 500. The logic is in lib/preview/handlers.ts.
 */

import { cookies, draftMode } from 'next/headers'
import { exitPreview } from '@/lib/preview/handlers'
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/preview/session'

export const dynamic = 'force-dynamic'

export async function POST(request: Request): Promise<Response> {
  return exitPreview(request, {
    draftMode,
    clearSession: async () => {
      ;(await cookies()).set(SESSION_COOKIE, '', { ...sessionCookieOptions(process.env.NODE_ENV === 'production'), maxAge: 0 })
    },
  })
}
