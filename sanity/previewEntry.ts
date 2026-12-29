/**
 * Draft preview entry from the Studio (PR 6): the parts that need no Studio
 * runtime, so they can be tested. The action itself is sanity/previewAction.tsx.
 *
 * Two clicks, no pre-opened window: the action's click creates a personal
 * preview secret (prepareSecret); a confirmation dialog then offers "Mở bản
 * xem trước", and that second, fresh click submits the secret into a new tab
 * (submitPreviewForm). A fresh click is what lets the browser open the tab, so
 * nothing depends on popup timing or on reusing a window.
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
 * Submits the secret to the enable route in a new tab. Call it only from a
 * click, so the browser allows the tab. `rel="noopener"` takes effect because
 * the tab is new (target "_blank"): the preview page gets no reference back to
 * the Studio. The form is always removed again, so the secret never stays in
 * the Studio page. Returns false instead of throwing if the browser refuses.
 */
export function submitPreviewForm(doc: FormDocument, secret: string): boolean {
  let form: HTMLFormElement | null = null
  try {
    form = doc.createElement('form')
    form.method = 'POST'
    form.action = PREVIEW_ENABLE_PATH
    form.target = '_blank'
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

export type PreparedSecret = { kind: 'ready'; secret: string } | { kind: 'failed' }

/**
 * The first click: creates the secret. Never throws and never rejects, so the
 * action's busy state always resets.
 */
export function prepareSecret(createSecret: () => Promise<string>): Promise<PreparedSecret> {
  let pending: Promise<string>
  try {
    pending = Promise.resolve(createSecret())
  } catch (error) {
    pending = Promise.reject(error)
  }
  return pending.then(
    (secret): PreparedSecret => (typeof secret === 'string' && secret ? { kind: 'ready', secret } : { kind: 'failed' }),
    (): PreparedSecret => ({ kind: 'failed' }),
  )
}

export const PREVIEW_COPY = {
  label: 'Xem trước trên trang web',
  title: 'Mở Trang chủ trên trang web với các bản nháp chưa xuất bản của Trang chủ và Cửa hàng (trong một giờ).',
  noContent: 'Chưa có nội dung để xem trước.',
  ready: 'Bản xem trước đã sẵn sàng. Bấm “Mở bản xem trước” để mở Trang chủ với các bản nháp trong một thẻ mới.',
  open: 'Mở bản xem trước',
  cancel: 'Đóng',
  failedHeader: 'Không thể mở bản xem trước',
  failed: 'Không mở được bản xem trước. Hãy thử lại; nếu vẫn lỗi, hãy liên hệ người quản trị trang web.',
} as const
