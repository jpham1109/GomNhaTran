/**
 * Draft preview entry from the Studio (PR 6): the parts that need no Studio
 * runtime, so they can be tested. The action itself is sanity/previewAction.tsx.
 *
 * The preview secret is sent to the site's enable route in the body of a
 * same-origin form POST, never in a URL, so it does not appear in the address
 * bar, browser history, referrers or the site's request URLs.
 *
 * Imported by the Studio and tests, so it uses no path aliases.
 */

/** Documents whose drafts the site previews (on the Homepage). */
export const PREVIEW_TYPES = ['homePage', 'store'] as const

export const PREVIEW_ENABLE_PATH = '/api/draft-mode/enable'
export const PREVIEW_WINDOW_NAME = 'gnt-draft-preview'

export const isPreviewType = (schemaType: string) => (PREVIEW_TYPES as readonly string[]).includes(schemaType)

/** Appends the preview action for Homepage and Store documents only. */
export function addPreviewAction<A>(actions: A[], schemaType: string, action: A): A[] {
  return isPreviewType(schemaType) ? [...actions, action] : actions
}

type FormDocument = {
  createElement(tag: 'form'): HTMLFormElement
  createElement(tag: 'input'): HTMLInputElement
  body: { appendChild(node: Node): unknown }
}

/**
 * Submits the secret to the enable route, into `target` (the named preview
 * window or "_blank"). `rel="noopener"`: a new tab gets no reference back to
 * the Studio. The form is always removed again, so the secret never stays in
 * the Studio page. Returns false instead of throwing if the browser refuses.
 */
export function submitPreviewForm(doc: FormDocument, secret: string, target: string): boolean {
  let form: HTMLFormElement | null = null
  try {
    form = doc.createElement('form')
    form.method = 'POST'
    form.action = PREVIEW_ENABLE_PATH
    form.target = target
    form.setAttribute('rel', 'noopener')
    form.style.display = 'none'
    const input = doc.createElement('input')
    input.type = 'hidden'
    input.name = 'secret'
    input.value = secret
    form.appendChild(input)
    doc.body.appendChild(form)
    form.submit()
    return true
  } catch {
    return false
  } finally {
    try {
      form?.remove()
    } catch {}
  }
}

/** The parts of a window the action uses: nothing else is touched. */
export type PreviewWindow = { readonly closed: boolean; close(): void; readonly location: { readonly href: string } }

/**
 * Whether the preview can be submitted into `win`: still open and showing
 * this origin (a fresh blank window or an earlier preview). A reused window
 * that has since navigated to another site cannot be inspected (reading its
 * location throws) and is left alone.
 */
export function isUsablePreviewWindow(win: PreviewWindow | null): win is PreviewWindow {
  try {
    return Boolean(win && !win.closed && typeof win.location.href === 'string')
  } catch {
    return false
  }
}

/** Closes `win` only if it is the blank window this click opened. */
function closeIfBlank(win: PreviewWindow | null): void {
  try {
    if (isUsablePreviewWindow(win) && win.location.href === 'about:blank') win.close()
  } catch {}
}

export type PreviewOutcome = { kind: 'opened' } | { kind: 'blocked'; secret: string } | { kind: 'failed' }

/**
 * The action's click handling. `openWindow` runs synchronously, during the
 * click, so popup blockers allow it; then the secret is created and submitted
 * into that window. Never throws and never rejects:
 * - "opened": submitted into the preview window;
 * - "blocked": no usable window (blocked, the browser threw, or a reused window
 *   now on another site) or the submission failed: the caller offers a dialog
 *   whose button submits from a fresh click (submitPreviewForm into "_blank");
 * - "failed": the secret could not be created.
 */
export function startPreview(deps: {
  openWindow: () => PreviewWindow | null
  createSecret: () => Promise<string>
  submit: (secret: string, target: string) => boolean
}): Promise<PreviewOutcome> {
  let win: PreviewWindow | null = null
  try {
    win = deps.openWindow()
  } catch {}
  let secret: Promise<string>
  try {
    secret = deps.createSecret()
  } catch (error) {
    secret = Promise.reject(error)
  }
  return Promise.resolve(secret)
    .then(
      (value): PreviewOutcome => {
        if (isUsablePreviewWindow(win) && deps.submit(value, PREVIEW_WINDOW_NAME)) return { kind: 'opened' }
        closeIfBlank(win)
        return { kind: 'blocked', secret: value }
      },
      (): PreviewOutcome => {
        closeIfBlank(win)
        return { kind: 'failed' }
      },
    )
    .catch((): PreviewOutcome => ({ kind: 'failed' }))
}

export const PREVIEW_COPY = {
  label: 'Xem trước trên trang web',
  title: 'Mở Trang chủ trên trang web với các bản nháp chưa xuất bản của Trang chủ và Cửa hàng (trong một giờ).',
  noContent: 'Chưa có nội dung để xem trước.',
  blockedHeader: 'Mở bản xem trước',
  blocked: 'Không mở được cửa sổ xem trước (trình duyệt có thể đã chặn cửa sổ mới). Bấm “Mở bản xem trước” để mở bản xem trước trong một thẻ mới.',
  blockedConfirm: 'Mở bản xem trước',
  cancel: 'Đóng',
  failedHeader: 'Không thể mở bản xem trước',
  failed: 'Không mở được bản xem trước. Hãy thử lại; nếu vẫn lỗi, hãy liên hệ người quản trị trang web.',
} as const
