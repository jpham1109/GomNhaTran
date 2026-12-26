import 'server-only'

/**
 * The authenticated draft client for preview (PR 6). Server-only: importing
 * this module from a Client Component fails the build, so the token can never
 * reach browser code.
 *
 * Least privilege: a dedicated, read-only Viewer robot token
 * (configured in lib/preview/config.ts). Never the CDN, never a
 * persistent cache: every read is `cache: 'no-store'` without cache tags, so a
 * draft response cannot enter the Next.js data cache that public pages read.
 * The public client (lib/sanity/client.ts) is separate and unchanged.
 *
 * Errors are not logged here: a caller that logs must not log the error
 * object or the client, only that the read failed.
 */

import { createClient, type SanityClient } from 'next-sanity'
import { apiVersion as SECRET_API_VERSION, fetchSecretQuery, tag as SECRET_TAG } from '@sanity/preview-url-secret/constants'
import { SANITY_API_VERSION } from './client'
import type { PreviewConfig } from '../preview/config'
import type { DraftFetch } from '../preview/draftReader'
import type { SecretRecord } from '../preview/secret'

export function createDraftClient(config: PreviewConfig): SanityClient {
  return createClient({
    projectId: config.projectId,
    dataset: config.dataset,
    apiVersion: SANITY_API_VERSION,
    token: config.token,
    perspective: 'drafts',
    useCdn: false,
    stega: false,
  })
}

/** Uncached draft reads (lib/preview/draftReader.ts). */
export function draftFetch(client: SanityClient): DraftFetch {
  return (query, tag) => client.fetch(query, {}, { cache: 'no-store', tag })
}

/** Looks up a personal preview secret (lib/preview/secret.ts), uncached. */
export function secretLookup(client: SanityClient): (secret: string) => Promise<SecretRecord | null> {
  const raw = client.withConfig({ perspective: 'raw', apiVersion: SECRET_API_VERSION, useCdn: false })
  return (secret) => raw.fetch<SecretRecord | null>(fetchSecretQuery, { secret }, { cache: 'no-store', tag: SECRET_TAG })
}
