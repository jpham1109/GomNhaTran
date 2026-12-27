/**
 * Responses of the preview enable and exit routes (PR 6).
 *
 * Every outcome is uncached and sends no referrer. Success always redirects
 * to the fixed path `/` (no destination is ever taken from the request), with
 * 303 so the browser follows with a GET. Failures share one generic message
 * that reveals nothing about which check failed; the status code differs only
 * for diagnosis in request logs.
 *
 * Imported by route handlers and tests, so it uses no path aliases.
 */

export const PREVIEW_HOME = '/'

const NO_CACHE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export const FAILURE_MESSAGE =
  'Không thể mở hoặc đóng chế độ xem trước. Hãy mở lại bản xem trước từ Studio, hoặc liên hệ người quản trị trang web.'

export function redirectHome(): Response {
  return new Response(null, { status: 303, headers: { ...NO_CACHE, Location: PREVIEW_HOME } })
}

export type FailureStatus = 400 | 401 | 403 | 404 | 413 | 415 | 500

export function previewFailure(status: FailureStatus): Response {
  return new Response(FAILURE_MESSAGE, { status, headers: { ...NO_CACHE, 'Content-Type': 'text/plain; charset=utf-8' } })
}
