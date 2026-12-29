// Shown in place of the Homepage when preview is active but draft content
// could not be read (for example, a revoked token). Nothing else is rendered,
// so published content is never mistaken for the preview.

export default function PreviewUnavailable() {
  return (
    <section lang="vi" className="container-page section-y text-text-primary" data-preview-unavailable>
      <h1 className="text-h2">Không tải được bản nháp</h1>
      <p className="mt-4 max-w-prose">
        Chế độ xem trước không đọc được nội dung chưa xuất bản, nên trang này không hiển thị nội dung nào để tránh nhầm với
        bản đã xuất bản. Hãy tải lại trang, mở lại bản xem trước từ Studio, hoặc thoát xem trước.
      </p>
    </section>
  )
}
