import Link from 'next/link'
import type { HomeStoreGroupView, HomeStoreRowView } from '@/lib/home/homepage'

// Homepage store rows (v0 `StoreRow`), grouped by kind. A row links only when
// the view model gives it a link (storeHref(): the Contact page or its store
// section); otherwise it is plain text. Temporary closures and changed hours
// come before the regular hours, which are then labelled as such
// (lib/stores/storePresentation.ts). Full details stay on the Contact page.
//
// A linked row is one focus target whose accessible name is the visible store
// name only (aria-labelledby), so the schedule and notices inside the row are
// not read out as the link text.

/**
 * The element ID of the row's name: the store's validated, unique public anchor
 * ID with a `home-` prefix, so it can never repeat between rows or equal a
 * Contact page section ID.
 */
const nameId = (store: HomeStoreRowView) => `home-${store.anchorId}`

function StoreRowBody({ store }: { store: HomeStoreRowView }) {
  const { visit } = store
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <p id={nameId(store)} className="font-serif text-h3 leading-[1.28] break-words">
          {store.name}
        </p>
        {store.place && <p className="text-body text-text-secondary text-pretty whitespace-pre-line break-words">{store.place}</p>}
        {visit.statusLabel && <p className="text-small text-text-secondary">{visit.statusLabel}</p>}
        {visit.closedToday && <p className="text-small font-medium text-text-primary">Closed today</p>}
        {visit.exceptions.map((exception) => (
          <p key={exception.key} className="text-small text-text-primary break-words">
            <span className="font-medium">{`${exception.label}${exception.dates ? ` (${exception.dates})` : ''}: `}</span>
            {exception.message}
          </p>
        ))}
        {visit.regularHours && (
          <p className="text-small tabular-nums text-text-secondary">
            {visit.regularHoursLabelled && <span className="block font-medium">Regular hours</span>}
            {visit.regularHours.map((line) => (
              <span key={line.days} className="block">
                {line.days}{' '}
                {line.hours.map((range, index) => (
                  <span key={range}>
                    {index > 0 && ', '}
                    <span className="whitespace-nowrap">{range}</span>
                  </span>
                ))}
              </span>
            ))}
          </p>
        )}
      </div>
      {store.href && (
        <span
          aria-hidden="true"
          className="pt-1 text-text-secondary transition-transform duration-500 ease-calm group-hover:translate-x-1 group-hover:text-text-primary"
        >
          →
        </span>
      )}
    </>
  )
}

const ROW = 'grid grid-cols-[1fr_auto] items-start gap-6 py-6'

export default function HomeStoreList({ groups }: { groups: HomeStoreGroupView[] }) {
  return (
    <div className="flex flex-col gap-12">
      {groups.map((group) => (
        <div key={group.kind} className="flex flex-col gap-4">
          <h3 className="text-label font-medium text-bamboo-main">{group.label}</h3>
          <ul className="flex flex-col">
            {group.stores.map((store) => (
              <li key={store.id} className="border-b border-border-subtle first:border-t">
                {store.href ? (
                  <Link href={store.href} aria-labelledby={nameId(store)} className={`group ${ROW}`}>
                    <StoreRowBody store={store} />
                  </Link>
                ) : (
                  <div className={ROW}>
                    <StoreRowBody store={store} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
