/**
 * The preview entry and exit logic (PR 6), behind the thin route handlers in
 * app/api/draft-mode/. Next.js Draft Mode, cookies and the draft client are
 * passed in, so every outcome can be tested without a server.
 *
 * Every outcome is a controlled, uncached response (lib/preview/responses.ts).
 * Nothing is logged and no error object leaves this module. Anything that
 * throws (initializing the draft client, reading the request, setting cookies)
 * becomes a generic 500. Draft Mode is enabled only after every check has
 * passed and the session has been signed. If setting the session cookie still
 * fails, Draft Mode is disabled and the session cleared again before the 500,
 * so a failure never leaves authorization cookies behind. Next.js merges
 * cookies set through its API into whatever response the route returns, and
 * the last value set for a name wins.
 *
 * Imported by route handlers and tests, so it uses no path aliases.
 */

import { previewSessionKey, type PreviewConfig } from './config'
import { isSameOriginRequest, readSecretField, validatePreviewSecret, type SecretRecord } from './secret'
import { createSession } from './session'
import { previewFailure, redirectHome } from './responses'

type DraftModeControl = { enable(): void; disable(): void }

export type EnableDeps = {
  config: () => PreviewConfig | null
  /** Builds the secret lookup (the draft client). May throw. */
  secretLookup: (config: PreviewConfig) => (secret: string) => Promise<SecretRecord | null>
  draftMode: () => Promise<DraftModeControl>
  setSession: (value: string) => Promise<void>
  clearSession: () => Promise<void>
  nowMs: () => number
}

export type ExitDeps = Pick<EnableDeps, 'draftMode' | 'clearSession'>

/** Undoes a partial entry. Best effort: the 500 follows either way. */
async function revoke(deps: ExitDeps): Promise<void> {
  try {
    ;(await deps.draftMode()).disable()
  } catch {}
  try {
    await deps.clearSession()
  } catch {}
}

export async function enablePreview(request: Request, deps: EnableDeps): Promise<Response> {
  let entering = false
  try {
    const config = deps.config()
    if (!config) return previewFailure(404)
    if (!isSameOriginRequest(request)) return previewFailure(403)

    const field = await readSecretField(request)
    if (!field.ok) return previewFailure(field.status)
    const lookup = deps.secretLookup(config)
    const valid = await validatePreviewSecret(field.secret, lookup, {
      origin: new URL(request.url).origin,
      nowMs: deps.nowMs(),
    })
    if (!valid) return previewFailure(401)

    const session = createSession(previewSessionKey(config), deps.nowMs())
    const draftMode = await deps.draftMode()
    entering = true
    draftMode.enable()
    await deps.setSession(session.value)
    return redirectHome()
  } catch {
    if (entering) await revoke(deps)
    return previewFailure(500)
  }
}

export async function exitPreview(request: Request, deps: ExitDeps): Promise<Response> {
  try {
    if (!isSameOriginRequest(request)) return previewFailure(403)
    ;(await deps.draftMode()).disable()
    await deps.clearSession()
    return redirectHome()
  } catch {
    return previewFailure(500)
  }
}
