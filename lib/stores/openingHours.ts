/**
 * Opening hours for Store documents: the data model, validation and display
 * helpers. Pure functions, shared by the Studio (validation) and the site
 * (display), so both apply exactly the same rules.
 *
 * Model (as stored in Sanity):
 *   openingHours: {
 *     status: 'unconfirmed' | 'confirmed'   // hours are shown only when confirmed
 *     mon … sun: { state?: 'open' | 'closed', intervals?: [{ opens, closes }] }
 *   }
 *   notices: [{ kind: 'closure' | 'changedHours' | 'info', message, startDate?, endDate? }]
 *
 * Rules:
 *  - Times are 24-hour "HH:mm". `24:00` is allowed only as a closing time.
 *    Intervals end on the day they start (no overnight intervals).
 *  - A day is either explicitly open (1–4 sorted, non-overlapping intervals)
 *    or explicitly closed (no intervals). Hours can be confirmed only when all
 *    seven days are determined and valid.
 *  - Notices apply on whole dates, inclusive at both ends, evaluated in Vietnam
 *    time (Asia/Ho_Chi_Minh). A notice without dates always applies. A closure
 *    notice overrides the regular hours on the dates it covers.
 *
 * Imported by the Studio, the app and tests, so it uses no path aliases.
 */

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

/** Studio labels. */
export const WEEKDAY_LABELS_VI: Record<Weekday, string> = {
  mon: 'Thứ Hai',
  tue: 'Thứ Ba',
  wed: 'Thứ Tư',
  thu: 'Thứ Năm',
  fri: 'Thứ Sáu',
  sat: 'Thứ Bảy',
  sun: 'Chủ Nhật',
}

export const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh'
export const MAX_INTERVALS_PER_DAY = 4
export const MAX_NOTICE_LENGTH = 300

export type OpeningInterval = { _key?: string; opens?: string | null; closes?: string | null }
export type DayState = 'open' | 'closed'
export type DayHours = { state?: DayState | null; intervals?: OpeningInterval[] | null }
export type HoursStatus = 'unconfirmed' | 'confirmed'
export type OpeningHours = { status?: HoursStatus | null } & Partial<Record<Weekday, DayHours | null>>

export type NoticeKind = 'closure' | 'changedHours' | 'info'
export type StoreNotice = {
  _key?: string
  kind?: NoticeKind | null
  message?: string | null
  startDate?: string | null
  endDate?: string | null
}

/** A validated weekly schedule: every day determined, intervals sorted. */
export type PublicDay = { day: Weekday; intervals: { opens: string; closes: string }[] }
export type PublicSchedule = PublicDay[]

// ── Times ────────────────────────────────────────────────────────────────

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Minutes after midnight, or null. `24:00` is accepted only when `asClose`. */
export function parseTime(value: string | null | undefined, asClose = false): number | null {
  if (typeof value !== 'string') return null
  if (asClose && value === '24:00') return 24 * 60
  const match = TIME_PATTERN.exec(value)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

function quarterHours(fromMinutes: number, toMinutes: number) {
  const out: string[] = []
  for (let m = fromMinutes; m <= toMinutes; m += 15) {
    out.push(m === 24 * 60 ? '24:00' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  }
  return out
}

/** Studio dropdown options: opening 00:00–23:45, closing 00:15–24:00. */
export const OPENING_TIME_OPTIONS = quarterHours(0, 23 * 60 + 45)
export const CLOSING_TIME_OPTIONS = quarterHours(15, 24 * 60)

/** "09:00" → "9:00". */
export function formatTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  return match ? `${Number(match[1])}:${match[2]}` : value
}

export function formatInterval(interval: { opens: string; closes: string }) {
  return `${formatTime(interval.opens)} – ${formatTime(interval.closes)}`
}

// ── Validation (messages in Vietnamese: they are shown in the Studio) ──────

export function validateInterval(interval: OpeningInterval): string[] {
  const errors: string[] = []
  const opens = parseTime(interval.opens)
  const closes = parseTime(interval.closes, true)
  if (interval.opens === '24:00') errors.push('24:00 chỉ dùng cho giờ đóng cửa.')
  else if (opens === null) errors.push('Chọn giờ mở cửa.')
  if (closes === null) errors.push('Chọn giờ đóng cửa.')
  if (opens !== null && closes !== null && closes <= opens) {
    errors.push('Giờ đóng cửa phải sau giờ mở cửa (không hỗ trợ khung giờ qua nửa đêm).')
  }
  return errors
}

export function validateDay(day: DayHours | null | undefined): string[] {
  const intervals = day?.intervals ?? []
  const state = day?.state
  if (!state) {
    return intervals.length ? ['Chọn "Mở cửa" hoặc "Đóng cửa" cho ngày này.'] : []
  }
  if (state === 'closed') {
    return intervals.length ? ['Ngày đóng cửa không được có khung giờ.'] : []
  }
  if (intervals.length === 0) return ['Ngày mở cửa cần ít nhất một khung giờ.']
  const errors: string[] = []
  if (intervals.length > MAX_INTERVALS_PER_DAY) errors.push(`Tối đa ${MAX_INTERVALS_PER_DAY} khung giờ mỗi ngày.`)
  intervals.forEach((interval, i) => {
    for (const message of validateInterval(interval)) errors.push(`Khung giờ ${i + 1}: ${message}`)
  })
  if (errors.length) return errors
  for (let i = 1; i < intervals.length; i++) {
    const previousClose = parseTime(intervals[i - 1].closes, true)!
    const opens = parseTime(intervals[i].opens)!
    if (opens < parseTime(intervals[i - 1].opens)!) {
      errors.push('Sắp xếp các khung giờ theo thứ tự thời gian.')
      break
    }
    if (opens < previousClose) {
      errors.push(`Khung giờ ${i + 1} trùng với khung giờ ${i}.`)
    }
  }
  return errors
}

/** All errors for the week, as `[day, message]` pairs. Confirmed hours require all seven days. */
export function validateOpeningHours(hours: OpeningHours | null | undefined): [Weekday, string][] {
  const errors: [Weekday, string][] = []
  const confirmed = hours?.status === 'confirmed'
  for (const day of WEEKDAYS) {
    const entry = hours?.[day]
    for (const message of validateDay(entry)) errors.push([day, message])
    if (confirmed && !entry?.state) {
      errors.push([day, 'Đã xác nhận giờ mở cửa thì cả bảy ngày phải được chọn "Mở cửa" hoặc "Đóng cửa".'])
    }
  }
  return errors
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isValidDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateNotice(notice: StoreNotice): string[] {
  const errors: string[] = []
  if (!notice.kind) errors.push('Chọn loại thông báo.')
  const message = notice.message?.trim() ?? ''
  if (!message) errors.push('Nhập nội dung thông báo.')
  else if (message.length > MAX_NOTICE_LENGTH) errors.push(`Tối đa ${MAX_NOTICE_LENGTH} ký tự.`)
  if (notice.startDate && !isValidDate(notice.startDate)) errors.push('Ngày bắt đầu không hợp lệ.')
  if (notice.endDate && !isValidDate(notice.endDate)) errors.push('Ngày kết thúc không hợp lệ.')
  if (notice.startDate && notice.endDate && notice.endDate < notice.startDate) {
    errors.push('Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.')
  }
  return errors
}

// ── Display ────────────────────────────────────────────────────────────────

/**
 * The weekly schedule that may be shown publicly, or null: hours unconfirmed,
 * any day undetermined or invalid, or closed every day. Callers also require
 * the store to be open to visitors (lib/stores/stores.ts).
 */
export function publicSchedule(hours: OpeningHours | null | undefined): PublicSchedule | null {
  if (hours?.status !== 'confirmed' || validateOpeningHours(hours).length > 0) return null
  const schedule = WEEKDAYS.map((day) => ({
    day,
    intervals:
      hours[day]?.state === 'open'
        ? (hours[day]!.intervals ?? []).map(({ opens, closes }) => ({ opens: opens!, closes: closes! }))
        : [],
  }))
  return schedule.some((d) => d.intervals.length > 0) ? schedule : null
}

export type DayGroup = { days: Weekday[]; intervals: { opens: string; closes: string }[] }

/** Monday → Sunday, merging neighbouring days with identical hours. */
export function groupWeek(schedule: PublicSchedule): DayGroup[] {
  const key = (d: PublicDay) => d.intervals.map((i) => `${i.opens}-${i.closes}`).join('|')
  const groups: (DayGroup & { key: string })[] = []
  for (const day of schedule) {
    const last = groups.at(-1)
    if (last && last.key === key(day)) last.days.push(day.day)
    else groups.push({ days: [day.day], intervals: day.intervals, key: key(day) })
  }
  return groups.map(({ days, intervals }) => ({ days, intervals }))
}

// ── Notices (Vietnam time, inclusive date ranges) ──────────────────────────

/** Today's date in Vietnam as "YYYY-MM-DD". */
export function vietnamDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Whether a valid notice applies on `date` ("YYYY-MM-DD"). Undated notices always apply. */
export function noticeAppliesOn(notice: StoreNotice, date: string): boolean {
  if (validateNotice(notice).length > 0) return false
  if (notice.startDate && date < notice.startDate) return false
  if (notice.endDate && date > notice.endDate) return false
  return true
}

/** Notices to show on `date`: closures first, then in their entered order. */
export function activeNotices(notices: StoreNotice[] | null | undefined, date: string): StoreNotice[] {
  const active = (notices ?? []).filter((notice) => noticeAppliesOn(notice, date))
  return [...active.filter((n) => n.kind === 'closure'), ...active.filter((n) => n.kind !== 'closure')]
}

/** True when a closure notice covers `date`; it overrides the regular hours for that date. */
export function isClosedByNotice(notices: StoreNotice[] | null | undefined, date: string): boolean {
  return activeNotices(notices, date).some((notice) => notice.kind === 'closure')
}
