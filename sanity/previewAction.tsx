/**
 * "Xem trước trên trang web": the Studio document action that opens the
 * site's Homepage in draft preview (PR 6), on Homepage and Store documents.
 *
 * Two clicks, no pre-opened window:
 * 1. The action's click creates a personal preview secret with the editor's
 *    own Studio session (@sanity/preview-url-secret): a draft system document
 *    of type `sanity.previewUrlSecret`, valid for one hour. The same call
 *    deletes expired secrets of that type. Nothing else in the dataset is
 *    written.
 * 2. A confirmation dialog offers "Mở bản xem trước". That fresh click POSTs
 *    the secret in a form body to the site's enable route, into a new tab with
 *    no reference back to the Studio (sanity/previewEntry.ts).
 *
 * prepareSecret() never throws, so the busy state always resets. If the
 * secret cannot be created or the submission is refused, a failure dialog is
 * shown. No shared preview links, no Presentation tool, no visual editing.
 */

import { useCallback, useState } from 'react'
import { useClient, useCurrentUser, type DocumentActionComponent, type DocumentActionsResolver } from 'sanity'
import { createPreviewSecret } from '@sanity/preview-url-secret/create-secret'
import { PREVIEW_COPY, addPreviewAction, prepareSecret, submitPreviewForm, type PreparedSecret } from './previewEntry'

type Dialog = PreparedSecret | null

export const PreviewDraftAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: '2025-02-19' })
  const user = useCurrentUser()
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const hasContent = Boolean(props.draft || props.published)

  const onHandle = useCallback(() => {
    setBusy(true)
    prepareSecret(() =>
      createPreviewSecret(client, 'gnt-studio-preview-action', `${window.location.origin}/studio`, user?.id).then(
        ({ secret }) => secret,
      ),
    )
      .then(setDialog)
      .finally(() => setBusy(false))
  }, [client, user?.id])

  const close = () => setDialog(null)

  return {
    label: PREVIEW_COPY.label,
    title: hasContent ? PREVIEW_COPY.title : PREVIEW_COPY.noContent,
    disabled: busy || !hasContent,
    onHandle,
    dialog:
      dialog?.kind === 'ready'
        ? {
            type: 'confirm',
            message: PREVIEW_COPY.ready,
            confirmButtonText: PREVIEW_COPY.open,
            cancelButtonText: PREVIEW_COPY.cancel,
            onConfirm: () => {
              // The second, fresh click: the browser allows the new tab.
              setDialog(submitPreviewForm(document, dialog.secret) ? null : { kind: 'failed' })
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
