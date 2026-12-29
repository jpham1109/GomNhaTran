import type { PreviewState } from '@/lib/preview/state'

// The draft preview indicator (PR 6), shown on every site page while the
// browser is in preview (Draft Mode enabled), in Vietnamese for the owner.
// It says exactly what is previewed (Homepage and Store content only), that
// preview applies to every tab of this browser, and when it ends. The exit
// button posts to the same-origin exit route; no JavaScript is needed.
// Sticky at the bottom of the viewport, after the footer in the flow, so it
// never covers page content at the end of the page.

const COPY = {
  active: {
    title: 'Đang xem trước bản nháp',
    body: [
      'Chỉ Trang chủ và thông tin Cửa hàng hiển thị bản nháp chưa xuất bản. Các trang và nội dung khác vẫn là bản đã xuất bản.',
      'Chế độ này áp dụng cho mọi thẻ của trình duyệt này và tự kết thúc sau một giờ kể từ khi mở.',
    ],
  },
  ended: {
    title: 'Phiên xem trước đã kết thúc',
    body: ['Trang đang hiển thị nội dung đã xuất bản. Hãy mở lại bản xem trước từ Studio nếu cần.'],
  },
} as const

export default function PreviewBanner({ state }: { state: Exclude<PreviewState, 'off'> }) {
  const copy = COPY[state]
  return (
    <aside
      lang="vi"
      aria-label="Chế độ xem trước"
      data-preview-banner={state}
      className="sticky bottom-0 z-50 w-full border-t border-ceramic/30 bg-brick text-ceramic shadow-[0_-4px_16px_rgba(0,0,0,0.18)]"
    >
      {/* Mobile: title and exit button share the first row, the explanation
          spans the width below. Wider screens: text left, button right. */}
      <div className="container-page grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-2.5 text-[0.8125rem] leading-snug sm:gap-x-6 sm:py-3 sm:text-sm">
        <p className="font-semibold">{copy.title}</p>
        <form method="post" action="/api/draft-mode/disable" className="sm:row-span-2">
          <button
            type="submit"
            className="min-h-11 rounded-sm bg-ceramic px-4 py-2 font-semibold text-brick hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ceramic"
          >
            Thoát xem trước
          </button>
        </form>
        <div className="col-span-2 sm:col-span-1">
          {copy.body.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>
    </aside>
  )
}
