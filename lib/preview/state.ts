/**
 * Whether a request renders draft content (PR 6), decided in one place.
 *
 *  - 'off': Next.js Draft Mode is not enabled (every ordinary visitor, and
 *    every static render). Published content; no preview indicator.
 *  - 'active': Draft Mode is enabled AND preview is configured
 *    (lib/preview/config.ts) AND the signed session is valid and unexpired
 *    (lib/preview/session.ts). Homepage and Store drafts are rendered.
 *  - 'ended': Draft Mode is enabled but one of the other conditions fails
 *    (session expired or tampered, preview switched off, token removed or
 *    rotated). Published content only, with a notice and an exit button.
 *
 * Imported by server code and tests, so it uses no path aliases.
 */

import { previewSessionKey, type PreviewConfig } from './config'
import { verifySession } from './session'

export type PreviewState = 'off' | 'active' | 'ended'

export function resolvePreviewState(input: {
  draftModeEnabled: boolean
  config: PreviewConfig | null
  session: string | undefined
  nowMs: number
}): PreviewState {
  if (!input.draftModeEnabled) return 'off'
  if (!input.config) return 'ended'
  return verifySession(input.session, previewSessionKey(input.config), input.nowMs) ? 'active' : 'ended'
}
