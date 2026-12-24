/**
 * Studio safeguards for singleton documents (lib/sanity/singletons.ts) and
 * Store documents.
 *
 * These guide editors; they are not data-level uniqueness or an API-level
 * security boundary (the API, scripts and imports can still create or delete
 * documents). Frontend queries select canonical IDs and eligible stores only,
 * so stray documents are never shown.
 */

import type { DocumentActionComponent, NewDocumentOptionsResolver } from 'sanity'
import { isSingletonType } from '../lib/sanity/singletons'

// Singletons keep publish, unpublish, discard and restore: publication drives
// page availability (lib/links/navigationPolicy.ts). Duplicate and delete are
// removed so editors can't create a second copy or lose the page.
const SINGLETON_BLOCKED_ACTIONS = new Set(['duplicate', 'delete'])

// Stores are retired by hiding them ("Hiển thị trên website"), never deleted,
// so links and history stay intact; duplicating would copy a store's public
// identifier and details into a second location.
const STORE_BLOCKED_ACTIONS = new Set(['duplicate', 'delete'])

function blockedActions(schemaType: string) {
  if (isSingletonType(schemaType)) return SINGLETON_BLOCKED_ACTIONS
  if (schemaType === 'store') return STORE_BLOCKED_ACTIONS
  return null
}

/**
 * Every creation entry point (the global "Create" menu, structure panes and
 * "Create new" inside reference inputs) reads these options. Singletons are
 * created only by opening them in the structure.
 */
export const newDocumentOptions: NewDocumentOptionsResolver = (prev) =>
  prev.filter((item) => !isSingletonType(item.templateId))

export function documentActions(
  prev: DocumentActionComponent[],
  { schemaType }: { schemaType: string },
): DocumentActionComponent[] {
  const blocked = blockedActions(schemaType)
  return blocked ? prev.filter(({ action }) => !action || !blocked.has(action)) : prev
}
