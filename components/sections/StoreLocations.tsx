import type { PublicStore, VisitStatus } from '@/lib/stores/stores'
import {
  activeNotices,
  formatInterval,
  groupWeek,
  isClosedByNotice,
  type NoticeKind,
  type StoreNotice,
  type Weekday,
} from '@/lib/stores/openingHours'

// Structural rendering of shared Store documents in the Contact page's current
// style. The visual redesign of Stores & Contact is scheduled separately (PR 8).

const DAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

const VISIT_STATUS_LABELS: Record<VisitStatus, string> = {
  open: 'Open to visitors',
  appointment: 'By appointment only',
  temporarilyClosed: 'Temporarily closed',
  private: 'Not open to visitors',
}

// Temporary exceptions are labelled so they read as overriding the regular
// weekly hours, which are labelled "Regular hours" whenever an exception applies.
const NOTICE_LABELS: Record<NoticeKind, string | null> = {
  closure: 'Temporary closure',
  changedHours: 'Changed hours',
  info: null,
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const formatDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`))

/** "5 Feb 2027 – 8 Feb 2027", "From …", "Until …", or null for undated notices. */
function noticeDates({ startDate, endDate }: StoreNotice) {
  if (startDate && endDate) return startDate === endDate ? formatDate(startDate) : `${formatDate(startDate)} – ${formatDate(endDate)}`
  if (startDate) return `From ${formatDate(startDate)}`
  if (endDate) return `Until ${formatDate(endDate)}`
  return null
}

function dayRange(days: Weekday[]) {
  const first = DAY_NAMES[days[0]]
  return days.length === 1 ? first : `${first} – ${DAY_NAMES[days[days.length - 1]]}`
}

type StoreLocationsProps = {
  stores: PublicStore[]
  /** Today's date in Vietnam ("YYYY-MM-DD"), for dated notices. */
  today: string
}

export default function StoreLocations({ stores, today }: StoreLocationsProps) {
  if (stores.length === 0) return null
  return (
    <div className="flex flex-col gap-6">
      <p className="text-xs uppercase tracking-widest text-text-secondary">Visit</p>
      {stores.map((store) => {
        const notices = activeNotices(store.notices, today)
        const closedToday = isClosedByNotice(store.notices, today)
        const hoursException = notices.some((notice) => notice.kind === 'closure' || notice.kind === 'changedHours')
        return (
          <div key={store.id} id={store.anchorId} className="scroll-mt-32">
            <p className="text-sm font-medium text-text-primary">{store.name}</p>
            {store.areaLabel && <p className="mt-1 text-sm text-text-secondary">{store.areaLabel}</p>}
            {store.address && <p className="mt-1 text-text-secondary whitespace-pre-line">{store.address}</p>}
            {store.visitStatus !== 'open' && (
              <p className="mt-2 text-sm text-text-secondary">{VISIT_STATUS_LABELS[store.visitStatus]}</p>
            )}
            {closedToday && <p className="mt-2 text-sm font-medium text-text-primary">Closed today</p>}
            {notices.map((notice) => {
              const label = notice.kind ? NOTICE_LABELS[notice.kind] : null
              const dates = noticeDates(notice)
              return (
                <p key={notice._key ?? notice.message} className="mt-2 text-sm text-text-primary" data-notice={notice.kind}>
                  {label && <span className="font-medium">{`${label}${dates ? ` (${dates})` : ''}: `}</span>}
                  {notice.message}
                  {!label && dates && <span className="text-text-secondary">{` (${dates})`}</span>}
                </p>
              )
            })}
            {store.schedule && hoursException && (
              <p className="mt-3 text-sm text-text-secondary" data-regular-hours-note="">
                Regular hours — the temporary changes above take precedence on the dates shown.
              </p>
            )}
            {store.schedule && (
              <dl
                aria-label="Regular weekly hours"
                className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-text-secondary" data-closed-today={closedToday || undefined}>
                {groupWeek(store.schedule).map((group) => (
                  <div key={group.days.join('-')} className="contents">
                    <dt>{dayRange(group.days)}</dt>
                    <dd>{group.intervals.length ? group.intervals.map(formatInterval).join(', ') : 'Closed'}</dd>
                  </div>
                ))}
              </dl>
            )}
            {store.visitingNote && <p className="mt-2 text-sm text-text-secondary whitespace-pre-line">{store.visitingNote}</p>}
            {store.phone && (
              <a href={`tel:${store.phone.replace(/\s/g, '')}`} className="mt-2 block text-sm text-text-primary hover:text-bamboo-main transition-colors">
                {store.phone}
              </a>
            )}
            {store.directionsUrl && (
              <a
                href={store.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 block text-sm text-text-primary hover:text-bamboo-main transition-colors"
              >
                Get directions
              </a>
            )}
          </div>
        )
      })}
    </div>
  )
}
