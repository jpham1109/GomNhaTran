/**
 * How a store's visiting details read on the site: English display labels and
 * the precedence of temporary notices over the regular weekly hours. Shared by
 * the Contact page's store list (components/sections/StoreLocations.tsx) and
 * the Homepage store rows (lib/home/homepage.ts), so both apply one policy.
 *
 * Notices are evaluated on a date in Vietnam ("YYYY-MM-DD", from vietnamDate()
 * in Asia/Ho_Chi_Minh), passed in by the caller; nothing here reads the clock.
 *
 * Imported by the app and tests, so it uses no path aliases.
 */

import {
  activeNotices,
  formatInterval,
  groupWeek,
  isClosedByNotice,
  type NoticeKind,
  type PublicSchedule,
  type StoreNotice,
  type Weekday,
} from './openingHours'
import type { PublicStore, StoreKind, VisitStatus } from './stores'

export const DAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

export const DAY_NAMES_SHORT: Record<Weekday, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
}

export const VISIT_STATUS_LABELS: Record<VisitStatus, string> = {
  open: 'Open to visitors',
  appointment: 'By appointment only',
  temporarilyClosed: 'Temporarily closed',
  private: 'Not open to visitors',
}

/** Group headings for stores of one kind (singular, plural). */
export const STORE_KIND_LABELS: Record<StoreKind, [string, string]> = {
  boutique: ['Boutique', 'Boutiques'],
  studio: ['Studio', 'Studios'],
}

// Temporary exceptions are labelled so they read as overriding the regular
// weekly hours, which are labelled "Regular hours" whenever an exception applies.
export const NOTICE_LABELS: Record<NoticeKind, string | null> = {
  closure: 'Temporary closure',
  changedHours: 'Changed hours',
  info: null,
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const formatDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`))

/** "5 Feb 2027 – 8 Feb 2027", "From …", "Until …", or null for undated notices. */
export function noticeDates({ startDate, endDate }: StoreNotice) {
  if (startDate && endDate) return startDate === endDate ? formatDate(startDate) : `${formatDate(startDate)} – ${formatDate(endDate)}`
  if (startDate) return `From ${formatDate(startDate)}`
  if (endDate) return `Until ${formatDate(endDate)}`
  return null
}

export function dayRange(days: Weekday[], names: Record<Weekday, string> = DAY_NAMES) {
  const first = names[days[0]]
  return days.length === 1 ? first : `${first} – ${names[days[days.length - 1]]}`
}

/** Whether a notice changes the hours (a closure or changed hours), as opposed to information. */
export const isHoursException = (notice: StoreNotice) => notice.kind === 'closure' || notice.kind === 'changedHours'

/** One line of the compact week: a day range and its hours ("Closed" when closed). */
export type WeekLine = { days: string; hours: string[] }

/**
 * The regular week in a few lines, neighbouring identical days merged:
 * "Mon – Sat" 8:00 – 12:00, 13:30 – 18:00; "Sun" Closed; one line "Every day …"
 * when all seven days match. Each time range is kept whole so it never breaks
 * across lines.
 */
export function compactWeek(schedule: PublicSchedule): WeekLine[] {
  const groups = groupWeek(schedule)
  const hours = (intervals: { opens: string; closes: string }[]) => (intervals.length ? intervals.map(formatInterval) : ['Closed'])
  if (groups.length === 1) return [{ days: 'Every day', hours: hours(groups[0].intervals) }]
  return groups.map((group) => ({ days: dayRange(group.days, DAY_NAMES_SHORT), hours: hours(group.intervals) }))
}

/** A compact week line as plain text: "Mon – Sat 8:00 – 12:00, 13:30 – 18:00". */
export const formatWeekLine = (line: WeekLine) => `${line.days} ${line.hours.join(', ')}`

export type StoreVisitSummary = {
  /** A label when the store is not simply open to visitors. */
  statusLabel: string | null
  /** A closure notice covers the date. */
  closedToday: boolean
  /** Active closure and changed-hours notices, closures first. */
  exceptions: { key: string; label: string; dates: string | null; message: string }[]
  /** The regular week (compactWeek), or null when no hours may be shown. */
  regularHours: WeekLine[] | null
  /** Label the regular hours as such: an exception takes precedence on its dates. */
  regularHoursLabelled: boolean
}

/**
 * A store's visiting details for a compact listing (the Homepage). Temporary
 * closures and changed hours come first and take precedence; regular hours
 * are shown only when the store is open to visitors with confirmed hours
 * (PublicStore.schedule), and are labelled "Regular hours" while an exception
 * applies. Information notices are left to the Contact page.
 */
export function storeVisitSummary(store: Pick<PublicStore, 'visitStatus' | 'schedule' | 'notices'>, today: string): StoreVisitSummary {
  const exceptions = activeNotices(store.notices, today)
    .filter(isHoursException)
    .map((notice, index) => ({
      key: notice._key ?? `${notice.kind}-${index}`,
      label: NOTICE_LABELS[notice.kind!]!,
      dates: noticeDates(notice),
      message: notice.message!.trim(),
    }))
  const regularHours = store.schedule ? compactWeek(store.schedule) : null
  return {
    statusLabel: store.visitStatus === 'open' ? null : VISIT_STATUS_LABELS[store.visitStatus],
    closedToday: isClosedByNotice(store.notices, today),
    exceptions,
    regularHours,
    regularHoursLabelled: Boolean(regularHours) && exceptions.length > 0,
  }
}
