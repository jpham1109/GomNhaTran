/**
 * Studio validation for Store documents (schemas/documents/store.ts).
 *
 * Each function returns `true` or a Vietnamese error message. Errors block
 * publishing in the Studio. This guides editors; it is not an API-level
 * security boundary (scripts and the API can still write anything), so the
 * site applies its own eligibility rules again (lib/stores/stores.ts).
 *
 * The rules themselves live in lib/stores/ so the Studio and the site share
 * them.
 */

import {
  HOURS_STATUSES,
  WEEKDAY_LABELS_VI,
  WEEKDAYS,
  isDayDetermined,
  validateDay,
  validateNotice,
  type DayHours,
  type OpeningHours,
  type StoreNotice,
} from '../lib/stores/openingHours'
import { STORE_SLUG_MAX_LENGTH, isValidStoreSlug, normalizeStoreSlug } from '../lib/stores/storeIds'
import { isValidDisplayOrder } from '../lib/stores/stores'

export type VisitStatus = 'open' | 'appointment' | 'temporarilyClosed' | 'private'
type StoreDoc = { visitStatus?: VisitStatus | null } | undefined

const result = (errors: string[]) => (errors.length ? errors.join(' ') : true)

/** Publishing requires the owner's confirmation of the store's details. */
export function validateOwnerConfirmed(value: unknown): true | string {
  return value === true
    ? true
    : 'Chỉ xuất bản sau khi chủ cơ sở đã xác nhận thông tin. Đánh dấu "Đã xác nhận" khi thông tin chính xác.'
}

export function validateSlug(value: { current?: string } | undefined): true | string {
  const slug = value?.current
  if (!slug) return 'Tạo mã định danh (bấm "Generate").'
  if (slug.length > STORE_SLUG_MAX_LENGTH) return `Tối đa ${STORE_SLUG_MAX_LENGTH} ký tự.`
  if (!isValidStoreSlug(slug) || normalizeStoreSlug(slug) !== slug) {
    return 'Chỉ dùng chữ thường không dấu, số và dấu gạch ngang (ví dụ: bat-trang).'
  }
  return true
}

/**
 * Private locations (not open to visitors) must not publish a street address
 * or directions: everything published is publicly readable through the API.
 * Other locations need an address.
 */
export function validateAddress(value: string | undefined, document: StoreDoc): true | string {
  const hasValue = Boolean(value?.trim())
  if (document?.visitStatus === 'private') {
    return hasValue ? 'Địa điểm không đón khách: không nhập địa chỉ chi tiết (thông tin đã xuất bản là công khai).' : true
  }
  return hasValue ? true : 'Nhập địa chỉ.'
}

export function validateDirectionsUrl(value: string | undefined, document: StoreDoc): true | string {
  if (!value) return true
  if (document?.visitStatus === 'private') return 'Địa điểm không đón khách: không thêm liên kết chỉ đường.'
  return /^https:\/\//.test(value) ? true : 'Liên kết phải bắt đầu bằng https://'
}

export function validatePhone(value: string | undefined): true | string {
  if (!value) return true
  return /^\+?[0-9][0-9 ]{6,18}[0-9]$/.test(value.trim()) ? true : 'Chỉ dùng số, khoảng trắng và dấu + ở đầu.'
}

export function validateDisplayOrder(value: unknown): true | string {
  return isValidDisplayOrder(value) ? true : 'Nhập số nguyên từ 0 trở lên (số nhỏ hiển thị trước).'
}

export function validateDayHours(value: DayHours | undefined): true | string {
  return result(validateDay(value))
}

/** Week-level rule only (per-day errors are reported on each day). */
export function validateOpeningHoursCompleteness(value: OpeningHours | undefined): true | string {
  const status: unknown = value?.status
  if (status !== undefined && status !== null && !(HOURS_STATUSES as readonly unknown[]).includes(status)) {
    return 'Trạng thái giờ mở cửa không hợp lệ: chọn "Chưa xác nhận" hoặc "Đã xác nhận".'
  }
  if (status !== 'confirmed') return true
  // Same rule as the site (validateOpeningHours): an unknown state is not "determined".
  const missing = WEEKDAYS.filter((day) => !isDayDetermined(value?.[day])).map((day) => WEEKDAY_LABELS_VI[day])
  return missing.length
    ? `Đã xác nhận giờ mở cửa thì cả bảy ngày phải được chọn "Mở cửa" hoặc "Đóng cửa". Còn thiếu: ${missing.join(', ')}.`
    : true
}

export function validateStoreNotice(value: StoreNotice | undefined): true | string {
  return value ? result(validateNotice(value)) : true
}
