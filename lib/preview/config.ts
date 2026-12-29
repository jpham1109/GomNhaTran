/**
 * Draft preview configuration (PR 6), read on the server only.
 *
 * Fail-closed: preview is available only when GNT_DRAFT_PREVIEW_ENABLED is
 * exactly "true" (surrounding whitespace ignored) AND a Sanity project ID and a
 * read token are configured. Anything else (unset, "false", "1", "TRUE", a
 * typo, a missing or blank token) disables preview: the enable route refuses
 * every request and pages render published content only.
 *
 * The token is a dedicated, read-only Viewer robot token in
 * SANITY_API_READ_TOKEN. It has no NEXT_PUBLIC_ prefix, so Next.js never
 * inlines it into browser code; it is read only by server-only modules
 * (lib/preview/server.ts, lib/sanity/draftClient.ts) and is never logged,
 * rendered or put in a URL.
 *
 * Imported by server code and tests, so it uses no path aliases.
 */

import { hkdfSync } from 'node:crypto'

export const PREVIEW_ENABLED_ENV = 'GNT_DRAFT_PREVIEW_ENABLED'
export const PREVIEW_TOKEN_ENV = 'SANITY_API_READ_TOKEN'

export type PreviewConfig = {
  projectId: string
  dataset: string
  token: string
}

type Env = Record<string, string | undefined>

export function isPreviewEnabled(value: string | undefined): boolean {
  return value?.trim() === 'true'
}

/** The preview configuration, or null when preview must stay off. */
export function previewConfig(env: Env = process.env): PreviewConfig | null {
  if (!isPreviewEnabled(env[PREVIEW_ENABLED_ENV])) return null
  const token = env[PREVIEW_TOKEN_ENV]?.trim()
  const projectId = env.NEXT_PUBLIC_SANITY_PROJECT_ID?.trim()
  if (!token || !projectId) return null
  return { projectId, dataset: env.NEXT_PUBLIC_SANITY_DATASET?.trim() || 'production', token }
}

/**
 * The key that signs preview sessions (lib/preview/session.ts), derived from
 * the token. Rotating the token (a new value in SANITY_API_READ_TOKEN) changes
 * the key and so ends every open preview session.
 */
export function previewSessionKey(config: Pick<PreviewConfig, 'token'>): Buffer {
  return Buffer.from(hkdfSync('sha256', config.token, 'gnt-draft-preview', 'preview-session-v1', 32))
}
