// Store visiting details: labels and notice precedence. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WEEKDAYS, vietnamDate, type DayHours, type OpeningHours } from './openingHours'
import { selectPublicStores, type StoreRecord } from './stores'
import { compactWeek, formatWeekLine, storeVisitSummary, type WeekLine } from './storePresentation'

const lines = (week: WeekLine[] | null) => week?.map(formatWeekLine) ?? null

const open = (...intervals: [string, string][]): DayHours => ({
  state: 'open',
  intervals: intervals.map(([opens, closes]) => ({ opens, closes })),
})
const closed: DayHours = { state: 'closed', intervals: [] }
const week = (day: (d: (typeof WEEKDAYS)[number]) => DayHours, status: 'confirmed' | 'unconfirmed' = 'confirmed'): OpeningHours => ({
  status,
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, day(d)])),
})

function store(overrides: Partial<StoreRecord>) {
  const record: StoreRecord = {
    _id: 'id', name: 'Store', slug: 'store', kind: 'boutique', areaLabel: 'Area', address: 'Address',
    description: null, image: null, phone: null, directionsUrl: null, visitStatus: 'open', visitingNote: null,
    openingHours: week(() => open(['08:00', '18:00'])), notices: null, websiteVisible: true, ownerConfirmed: true,
    displayOrder: 10, ...overrides,
  }
  const [selected] = selectPublicStores([record])
  assert.ok(selected, 'fixture store must be eligible')
  return selected
}

const TODAY = '2027-02-06'

test('identical hours every day read as one line', () => {
  assert.deepEqual(lines(storeVisitSummary(store({}), TODAY).regularHours), ['Every day 8:00 – 18:00'])
})

test('multiple intervals and closed days are merged by neighbouring days', () => {
  const hours = week((d) => (d === 'sun' ? closed : open(['08:00', '12:00'], ['13:30', '18:00'])))
  assert.deepEqual(storeVisitSummary(store({ openingHours: hours }), TODAY).regularHours, [
    { days: 'Mon – Sat', hours: ['8:00 – 12:00', '13:30 – 18:00'] },
    { days: 'Sun', hours: ['Closed'] },
  ])
  assert.deepEqual(lines(storeVisitSummary(store({ openingHours: hours }), TODAY).regularHours), [
    'Mon – Sat 8:00 – 12:00, 13:30 – 18:00',
    'Sun Closed',
  ])
  const split = week((d) => (d === 'wed' ? closed : open(['09:00', '17:00'])))
  assert.deepEqual(lines(compactWeek(selectPublicStores([{ ...baseRecord(), openingHours: split }])[0].schedule!)), [
    'Mon – Tue 9:00 – 17:00',
    'Wed Closed',
    'Thu – Sun 9:00 – 17:00',
  ])
})

function baseRecord(): StoreRecord {
  return {
    _id: 'b', name: 'B', slug: 'b', kind: 'boutique', areaLabel: null, address: null, description: null, image: null,
    phone: null, directionsUrl: null, visitStatus: 'open', visitingNote: null, openingHours: null, notices: null,
    websiteVisible: true, ownerConfirmed: true, displayOrder: 1,
  }
}

test('unconfirmed hours are never shown', () => {
  const summary = storeVisitSummary(store({ openingHours: week(() => open(['08:00', '18:00']), 'unconfirmed') }), TODAY)
  assert.equal(summary.regularHours, null)
  assert.equal(summary.statusLabel, null)
})

test('appointment-only, temporarily closed and private locations are labelled and show no hours', () => {
  const appointment = storeVisitSummary(store({ visitStatus: 'appointment' }), TODAY)
  assert.equal(appointment.statusLabel, 'By appointment only')
  assert.equal(appointment.regularHours, null)
  assert.equal(storeVisitSummary(store({ visitStatus: 'temporarilyClosed' }), TODAY).statusLabel, 'Temporarily closed')
  const privateStore = store({ visitStatus: 'private' })
  assert.equal(privateStore.address, null, 'private locations never expose an address')
  assert.equal(storeVisitSummary(privateStore, TODAY).statusLabel, 'Not open to visitors')
  // A missing or unknown visit status is treated as private (lib/stores/stores.ts): never "open".
  assert.equal(storeVisitSummary(store({ visitStatus: null }), TODAY).statusLabel, 'Not open to visitors')
})

test('an active changed-hours notice comes first and labels the regular hours', () => {
  const summary = storeVisitSummary(
    store({ notices: [{ _key: 'c', kind: 'changedHours', message: ' Open 9:00 – 12:00 only. ', startDate: '2027-02-05', endDate: '2027-02-07' }] }),
    TODAY,
  )
  assert.deepEqual(summary.exceptions, [
    { key: 'c', label: 'Changed hours', dates: '5 Feb 2027 – 7 Feb 2027', message: 'Open 9:00 – 12:00 only.' },
  ])
  assert.equal(summary.closedToday, false)
  assert.deepEqual(lines(summary.regularHours), ['Every day 8:00 – 18:00'])
  assert.equal(summary.regularHoursLabelled, true)
})

test('an active closure marks the store closed today, before changed hours; info notices are left out', () => {
  const summary = storeVisitSummary(
    store({
      notices: [
        { _key: 'i', kind: 'info', message: 'Parking nearby.' },
        { _key: 'h', kind: 'changedHours', message: 'Short hours.' },
        { _key: 'x', kind: 'closure', message: 'Closed for Tết.', startDate: TODAY, endDate: TODAY },
      ],
    }),
    TODAY,
  )
  assert.equal(summary.closedToday, true)
  assert.deepEqual(summary.exceptions.map((e) => e.key), ['x', 'h'])
  assert.equal(summary.exceptions[0].dates, '6 Feb 2027')
  assert.equal(summary.regularHoursLabelled, true)
})

test('notices outside their dates, malformed notices and no notices leave the regular hours unlabelled', () => {
  const summary = storeVisitSummary(
    store({
      notices: [
        { _key: 'past', kind: 'closure', message: 'Past.', startDate: '2027-01-01', endDate: '2027-01-02' },
        { _key: 'future', kind: 'changedHours', message: 'Future.', startDate: '2027-03-01' },
        { _key: 'bad', kind: 'holiday' as never, message: 'Unknown kind.' },
        { _key: 'blank', kind: 'closure', message: '   ' },
      ],
    }),
    TODAY,
  )
  assert.deepEqual(summary.exceptions, [])
  assert.equal(summary.closedToday, false)
  assert.equal(summary.regularHoursLabelled, false)
})

test('notice dates are Vietnam dates (Asia/Ho_Chi_Minh), supplied by the caller', () => {
  const notices = [{ _key: 'x', kind: 'closure' as const, message: 'Closed.', startDate: '2027-02-05', endDate: '2027-02-05' }]
  // 17:30 UTC on 4 Feb is already 5 Feb in Vietnam (UTC+7).
  assert.equal(storeVisitSummary(store({ notices }), vietnamDate(new Date('2027-02-04T17:30:00Z'))).closedToday, true)
  assert.equal(storeVisitSummary(store({ notices }), vietnamDate(new Date('2027-02-04T16:59:00Z'))).closedToday, false)
})
