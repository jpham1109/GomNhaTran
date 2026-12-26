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

/** Submits the secret to the enable route, into `target` (a named window or "_blank"). */
export function submitPreviewForm(doc: FormDocument, secret: string, target: string): void {
  const form = doc.createElement('form')
  form.method = 'POST'
  form.action = PREVIEW_ENABLE_PATH
  form.target = target
  form.style.display = 'none'
  const input = doc.createElement('input')
  input.type = 'hidden'
  input.name = 'secret'
  input.value = secret
  form.appendChild(input)
  doc.body.appendChild(form)
  form.submit()
  form.remove()
}

export const PREVIEW_COPY = {
  label: 'Xem trước trên trang web',
  title: 'Mở Trang chủ trên trang web với các bản nháp chưa xuất bản của Trang chủ và Cửa hàng (trong một giờ).',
  noContent: 'Chưa có nội dung để xem trước.',
  opening: 'Đang mở bản xem trước…',
  blockedHeader: 'Mở bản xem trước',
  blocked: 'Trình duyệt đã chặn cửa sổ mới. Bấm “Mở bản xem trước” để mở bản xem trước trong một thẻ mới.',
  blockedConfirm: 'Mở bản xem trước',
  cancel: 'Đóng',
  failedHeader: 'Không thể mở bản xem trước',
  failed: 'Không tạo được mã xem trước. Hãy thử lại; nếu vẫn lỗi, hãy liên hệ người quản trị trang web.',
} as const
