/**
 * Studio safeguards for singleton documents (lib/sanity/singletons.ts).
 *
 * These guide editors; they are not data-level uniqueness (the API, scripts
 * and imports can still create documents). Frontend queries select canonical
 * IDs, so stray documents are never shown.
 */

import type { DocumentActionComponent, NewDocumentOptionsResolver } from 'sanity'
import { isSingletonType } from '../lib/sanity/singletons'

// Singletons keep publish, unpublish, discard and restore: publication drives
// page availability (lib/links/navigationPolicy.ts). Duplicate and delete are
// removed so editors can't create a second copy or lose the page.
const SINGLETON_BLOCKED_ACTIONS = new Set(['duplicate', 'delete'])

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
  return isSingletonType(schemaType)
    ? prev.filter(({ action }) => !action || !SINGLETON_BLOCKED_ACTIONS.has(action))
    : prev
}
