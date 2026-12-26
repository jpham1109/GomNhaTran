import type { PublicStore } from '@/lib/stores/stores'
import { activeNotices, formatInterval, groupWeek, isClosedByNotice } from '@/lib/stores/openingHours'
import { NOTICE_LABELS, VISIT_STATUS_LABELS, dayRange, isHoursException, noticeDates } from '@/lib/stores/storePresentation'

// Structural rendering of shared Store documents in the Contact page's current
// style. The visual redesign of Stores & Contact is scheduled separately (PR 8).
// Labels and notice precedence: lib/stores/storePresentation.ts (shared with
// the Homepage store rows).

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
        const hoursException = notices.some(isHoursException)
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
