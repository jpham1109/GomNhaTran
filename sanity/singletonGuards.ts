/**
 * Studio safeguards for singleton documents (lib/sanity/singletons.ts) and
 * Store documents.
 *
 * These guide editors; they are not data-level uniqueness or an API-level
 * security boundary (the API, scripts and imports can still create or delete
 * documents). Frontend queries select canonical IDs and eligible stores only,
 * so stray documents are never shown.
 */

import type { DocumentActionComponent, DocumentActionProps, NewDocumentOptionsResolver } from 'sanity'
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

// ── "Discard changes" on draft-only singletons ────────────────────────────
//
// Several singletons exist only as a draft. For them, "Discard changes"
// deletes the only copy. Sanity 5.12 offers two ways to discard a draft:
//  1. the footer action `discardChanges` — wrapped here;
//  2. the Draft chip's context menu in the document header, which calls the
//     discard operation directly (not through document actions). That menu
//     exists only while the Releases tool is installed, which
//     sanity/studioOptions.ts turns off.
// Both depend on Sanity internals: repeat the browser acceptance checks
// (docs/project/hosting.md → "Owner access") after every Sanity upgrade.

export const DISCARD_DISABLED_MESSAGE =
  'Trang này chưa được xuất bản, nên bản nháp là bản duy nhất: không thể hủy toàn bộ thay đổi. ' +
  'Để hoàn tác một thay đổi, dùng Lịch sử (History).'

/** Published state is known and a published version exists. Anything else fails closed. */
export function hasKnownPublishedVersion(props: Pick<DocumentActionProps, 'ready' | 'published'>): boolean {
  const published = props.published as { _id?: unknown } | null | undefined
  return props.ready === true && typeof published?._id === 'string' && published._id.length > 0
}

/**
 * Wraps Sanity's discard action. The original hook always runs (keeping
 * React's hook order); its result passes through unchanged once a published
 * version is known to exist, and is disabled otherwise (no published version,
 * still loading, or unknown).
 */
export function guardDraftOnlyDiscard(original: DocumentActionComponent): DocumentActionComponent {
  const Guarded: DocumentActionComponent = (props) => {
    const description = original(props)
    if (!description || hasKnownPublishedVersion(props)) return description
    return { ...description, disabled: true, title: DISCARD_DISABLED_MESSAGE, dialog: null }
  }
  Guarded.action = original.action
  Guarded.displayName = 'SingletonGuardedDiscardChangesAction'
  return Guarded
}

export function documentActions(
  prev: DocumentActionComponent[],
  { schemaType }: { schemaType: string },
): DocumentActionComponent[] {
  const blocked = blockedActions(schemaType)
  if (!blocked) return prev
  const allowed = prev.filter(({ action }) => !action || !blocked.has(action))
  // Stores keep Sanity's ordinary discard behaviour.
  if (!isSingletonType(schemaType)) return allowed
  return allowed.map((component) => (component.action === 'discardChanges' ? guardDraftOnlyDiscard(component) : component))
}
