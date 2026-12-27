/**
 * "Xem trước trên trang web": the Studio document action that opens the
 * site's Homepage in draft preview (PR 6), on Homepage and Store documents.
 *
 * 1. On click, a named window is opened at once (while the click still counts
 *    as a user gesture, so popup blockers allow it).
 * 2. A personal preview secret is created with the editor's own Studio
 *    session (@sanity/preview-url-secret): a draft system document of type
 *    `sanity.previewUrlSecret`, valid for one hour. The same call deletes
 *    expired secrets of that type. Nothing else in the dataset is written.
 * 3. The secret is POSTed in a form body to the site's enable route
 *    (sanity/previewEntry.ts), into that window.
 *
 * The flow is startPreview() in sanity/previewEntry.ts: it never throws, so
 * the busy state always resets. The Studio reads only whether the window is
 * closed and whether it still shows this origin; it never writes to it. If
 * there is no usable window (blocked, a browser error, or a reused window now
 * on another site) or the submission fails, a dialog offers a button that
 * submits the form into a new tab from a fresh click. No shared preview links,
 * no Presentation tool, no visual editing.
 */

import { useCallback, useState } from 'react'
import { useClient, useCurrentUser, type DocumentActionComponent, type DocumentActionsResolver } from 'sanity'
import { createPreviewSecret } from '@sanity/preview-url-secret/create-secret'
import { PREVIEW_COPY, PREVIEW_WINDOW_NAME, addPreviewAction, startPreview, submitPreviewForm } from './previewEntry'

type Dialog = { kind: 'blocked'; secret: string } | { kind: 'failed' } | null

export const PreviewDraftAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: '2025-02-19' })
  const user = useCurrentUser()
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const hasContent = Boolean(props.draft || props.published)

  const onHandle = useCallback(() => {
    setBusy(true)
    startPreview({
      openWindow: () => window.open('', PREVIEW_WINDOW_NAME),
      createSecret: () =>
        createPreviewSecret(client, 'gnt-studio-preview-action', `${window.location.origin}/studio`, user?.id).then(
          ({ secret }) => secret,
        ),
      submit: (secret, target) => submitPreviewForm(document, secret, target),
    })
      .then((outcome) => setDialog(outcome.kind === 'opened' ? null : outcome))
      .finally(() => setBusy(false))
  }, [client, user?.id])

  const close = () => setDialog(null)

  return {
    label: PREVIEW_COPY.label,
    title: hasContent ? PREVIEW_COPY.title : PREVIEW_COPY.noContent,
    disabled: busy || !hasContent,
    onHandle,
    dialog:
      dialog?.kind === 'blocked'
        ? {
            type: 'confirm',
            message: PREVIEW_COPY.blocked,
            confirmButtonText: PREVIEW_COPY.blockedConfirm,
            cancelButtonText: PREVIEW_COPY.cancel,
            onConfirm: () => {
              // A fresh click: the browser allows the new tab.
              setDialog(submitPreviewForm(document, dialog.secret, '_blank') ? null : { kind: 'failed' })
            },
            onCancel: close,
          }
        : dialog?.kind === 'failed'
          ? { type: 'dialog', header: PREVIEW_COPY.failedHeader, content: PREVIEW_COPY.failed, onClose: close }
          : null,
  }
}
PreviewDraftAction.displayName = 'PreviewDraftAction'

/** Adds the preview action to Homepage and Store documents, after `resolve`. */
export function withPreviewAction(
  resolve: (prev: Parameters<DocumentActionsResolver>[0] & object, context: { schemaType: string }) => DocumentActionComponent[],
): DocumentActionsResolver {
  return (prev, context) => addPreviewAction(resolve(prev, context), context.schemaType, PreviewDraftAction)
}
