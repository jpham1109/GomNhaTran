/**
 * Preview entry (PR 6): POST only, from the Studio's preview action
 * (sanity/previewAction.tsx). Fails closed, in this order:
 *
 *  1. preview configured (GNT_DRAFT_PREVIEW_ENABLED, token): otherwise 404;
 *  2. a same-origin POST: otherwise 403;
 *  3. a readable URL-encoded form body of at most 1 KB: otherwise 415, 413
 *     or 400;
 *  4. a valid personal preview secret in that body: otherwise 401.
 *
 * Then Next.js Draft Mode is enabled (its documented API and cookie), a signed
 * one-hour session cookie is set, and the browser is sent to `/`. Any
 * unexpected failure is a generic 500 that sets no authorization cookie. The
 * logic is in lib/preview/handlers.ts. Nothing is logged; other methods get
 * 405 from Next.js. Always noindex (/api).
 */

import { cookies, draftMode } from 'next/headers'
import { previewConfig } from '@/lib/preview/config'
import { enablePreview } from '@/lib/preview/handlers'
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/preview/session'
import { createDraftClient, secretLookup } from '@/lib/sanity/draftClient'

export const dynamic = 'force-dynamic'

const cookieOptions = () => sessionCookieOptions(process.env.NODE_ENV === 'production')

export async function POST(request: Request): Promise<Response> {
  return enablePreview(request, {
    config: () => previewConfig(),
    secretLookup: (config) => secretLookup(createDraftClient(config)),
    draftMode,
    setSession: async (value) => {
      ;(await cookies()).set(SESSION_COOKIE, value, cookieOptions())
    },
    clearSession: async () => {
      ;(await cookies()).set(SESSION_COOKIE, '', { ...cookieOptions(), maxAge: 0 })
    },
    nowMs: () => Date.now(),
  })
}
