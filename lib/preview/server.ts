import 'server-only'

/**
 * Per-request preview state and the draft reader (PR 6). Server-only.
 *
 * Reads Draft Mode first; the session cookie is read only when Draft Mode is
 * enabled, so ordinary (and static) renders never touch request cookies and
 * `/` stays statically rendered with its one-minute revalidation.
 */

import { cache } from 'react'
import { cookies, draftMode } from 'next/headers'
import { previewConfig } from './config'
import { SESSION_COOKIE } from './session'
import { resolvePreviewState, type PreviewState } from './state'
import { draftHomepageReader } from './draftReader'
import { createDraftClient, draftFetch } from '../sanity/draftClient'

export type { PreviewState }

export const getPreviewState = cache(async function getPreviewState(): Promise<PreviewState> {
  const draftModeEnabled = (await draftMode()).isEnabled
  if (!draftModeEnabled) return 'off'
  try {
    const session = (await cookies()).get(SESSION_COOKIE)?.value
    return resolvePreviewState({ draftModeEnabled, config: previewConfig(), session, nowMs: Date.now() })
  } catch {
    // Fail closed without logging: published content, the "ended" notice.
    return 'ended'
  }
})

/**
 * The Homepage and Store draft reader, or null when preview is not configured.
 * Creating the draft client may throw: callers call this inside their error
 * handling (app/(site)/page.tsx).
 */
export function getDraftHomepageReader() {
  const config = previewConfig()
  return config ? draftHomepageReader(draftFetch(createDraftClient(config))) : null
}
