// Opening hours model checks. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CLOSING_TIME_OPTIONS,
  OPENING_TIME_OPTIONS,
  WEEKDAYS,
  activeNotices,
  formatInterval,
  groupWeek,
  isClosedByNotice,
  noticeAppliesOn,
  parseTime,
  publicSchedule,
  validateDay,
  validateInterval,
  validateNotice,
  validateOpeningHours,
  vietnamDate,
  type OpeningHours,
} from './openingHours'

const open = (...intervals: [string, string][]) => ({
  state: 'open' as const,
  intervals: intervals.map(([opens, closes]) => ({ opens, closes })),
})
const closed = { state: 'closed' as const, intervals: [] }
const week = (day: ReturnType<typeof open> | typeof closed, overrides: Partial<OpeningHours> = {}): OpeningHours => ({
  status: 'confirmed',
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, day])),
  ...overrides,
})

test('24:00 is allowed only as a closing time', () => {
  assert.equal(parseTime('24:00', true), 1440)
  assert.equal(parseTime('24:00'), null)
  assert.deepEqual(validateInterval({ opens: '18:00', closes: '24:00' }), [])
  assert.match(validateInterval({ opens: '24:00', closes: '24:00' }).join(), /24:00/)
  assert.ok(!OPENING_TIME_OPTIONS.includes('24:00'))
  assert.equal(CLOSING_TIME_OPTIONS.at(-1), '24:00')
  assert.equal(OPENING_TIME_OPTIONS[0], '00:00')
  assert.ok(!CLOSING_TIME_OPTIONS.includes('00:00'))
})

test('time format is strict 24-hour HH:mm', () => {
  for (const bad of ['9:00', '25:00', '12:60', '12:00 ', 'noon', '', null, undefined]) {
    assert.equal(parseTime(bad as string), null, String(bad))
  }
  assert.equal(parseTime('00:00'), 0)
  assert.equal(parseTime('23:59'), 1439)
})

test('intervals must close after they open, on the same day', () => {
  assert.equal(validateInterval({ opens: '09:00', closes: '09:00' }).length, 1)
  assert.equal(validateInterval({ opens: '22:00', closes: '02:00' }).length, 1)
  assert.equal(validateInterval({ opens: null, closes: null }).length, 2)
})

test('a day is explicitly open with intervals or explicitly closed without', () => {
  assert.deepEqual(validateDay(open(['09:00', '12:00'], ['13:30', '18:00'])), [])
  assert.deepEqual(validateDay(closed), [])
  assert.deepEqual(validateDay(undefined), [])
  assert.equal(validateDay({ state: 'open', intervals: [] }).length, 1)
  assert.equal(validateDay({ state: 'closed', intervals: [{ opens: '09:00', closes: '10:00' }] }).length, 1)
  assert.equal(validateDay({ intervals: [{ opens: '09:00', closes: '10:00' }] }).length, 1)
})

test('multiple intervals must be sorted and must not overlap', () => {
  assert.deepEqual(validateDay(open(['09:00', '12:00'], ['12:00', '18:00'])), [], 'touching is allowed')
  assert.match(validateDay(open(['09:00', '13:00'], ['12:00', '18:00'])).join(), /trùng/)
  assert.match(validateDay(open(['13:00', '18:00'], ['09:00', '12:00'])).join(), /thứ tự/)
  assert.match(validateDay(open(['06:00', '07:00'], ['08:00', '09:00'], ['10:00', '11:00'], ['12:00', '13:00'], ['14:00', '15:00'])).join(), /Tối đa/)
})

test('confirmed hours require all seven days to be determined', () => {
  const partial = week(open(['09:00', '18:00']), { sun: null })
  assert.deepEqual(validateOpeningHours(partial).map(([day]) => day), ['sun'])
  assert.deepEqual(validateOpeningHours({ ...partial, status: 'unconfirmed' }), [], 'unconfirmed drafts may be incomplete')
  assert.deepEqual(validateOpeningHours(week(open(['09:00', '18:00']), { sun: closed })), [])
})

test('only confirmed, complete, valid hours with an open day are public', () => {
  const valid = week(open(['09:00', '21:00']), { mon: closed })
  const schedule = publicSchedule(valid)
  assert.ok(schedule)
  assert.equal(schedule.length, 7)
  assert.deepEqual(schedule[0], { day: 'mon', intervals: [] })
  assert.equal(publicSchedule({ ...valid, status: 'unconfirmed' }), null)
  assert.equal(publicSchedule({ ...valid, status: undefined }), null)
  assert.equal(publicSchedule(week(open(['09:00', '21:00']), { sun: null })), null)
  assert.equal(publicSchedule(week(open(['10:00', '09:00']))), null, 'invalid hours are never shown')
  assert.equal(publicSchedule(week(closed)), null, 'closed every day')
  assert.equal(publicSchedule(null), null)
})

test('public schedule strips Sanity keys and keeps interval order', () => {
  const hours = week(closed, { tue: { state: 'open', intervals: [{ _key: 'a', opens: '08:00', closes: '11:30' }, { _key: 'b', opens: '14:00', closes: '24:00' }] } })
  assert.deepEqual(publicSchedule(hours)![1], { day: 'tue', intervals: [{ opens: '08:00', closes: '11:30' }, { opens: '14:00', closes: '24:00' }] })
})

test('weekly grouping merges neighbouring days with identical hours', () => {
  const schedule = publicSchedule(week(open(['09:00', '20:00']), { sat: open(['08:30', '21:00']), sun: open(['08:30', '21:00']) }))!
  assert.deepEqual(groupWeek(schedule).map((g) => g.days.join(',')), ['mon,tue,wed,thu,fri', 'sat,sun'])
  assert.equal(formatInterval(groupWeek(schedule)[1].intervals[0]), '8:30 – 21:00')
})

test('notice dates are inclusive and validated', () => {
  const tet = { kind: 'closure' as const, message: 'Nghỉ Tết', startDate: '2027-02-05', endDate: '2027-02-08' }
  assert.equal(noticeAppliesOn(tet, '2027-02-04'), false)
  assert.equal(noticeAppliesOn(tet, '2027-02-05'), true)
  assert.equal(noticeAppliesOn(tet, '2027-02-08'), true)
  assert.equal(noticeAppliesOn(tet, '2027-02-09'), false)
  assert.equal(noticeAppliesOn({ kind: 'info', message: 'Always' }, '2030-01-01'), true)
  assert.equal(noticeAppliesOn({ kind: 'info', message: 'From', startDate: '2027-01-01' }, '2026-12-31'), false)
  assert.equal(noticeAppliesOn({ kind: 'info', message: 'Until', endDate: '2027-01-01' }, '2027-01-02'), false)
  assert.equal(noticeAppliesOn({ ...tet, endDate: '2027-02-01' }, '2027-02-03'), false, 'reversed range never applies')
  assert.match(validateNotice({ ...tet, endDate: '2027-02-01' }).join(), /kết thúc/)
  assert.match(validateNotice({ ...tet, startDate: '2027-02-30' }).join(), /bắt đầu/)
  assert.match(validateNotice({ kind: 'info', message: ' ' }).join(), /nội dung/)
  assert.match(validateNotice({ kind: 'info', message: 'x'.repeat(301) }).join(), /300/)
  assert.match(validateNotice({ message: 'x' }).join(), /loại/)
})

test('notices are evaluated in Vietnam time', () => {
  // 2027-02-04 17:30 UTC is already 2027-02-05 00:30 in Vietnam (UTC+7).
  assert.equal(vietnamDate(new Date('2027-02-04T17:30:00Z')), '2027-02-05')
  assert.equal(vietnamDate(new Date('2027-02-04T16:59:00Z')), '2027-02-04')
})

test('closure notices override regular hours and are listed first', () => {
  const notices = [
    { kind: 'info' as const, message: 'Parking' },
    { kind: 'closure' as const, message: 'Tết', startDate: '2027-02-05', endDate: '2027-02-08' },
    { kind: 'changedHours' as const, message: 'Late opening', startDate: '2027-02-09', endDate: '2027-02-09' },
  ]
  assert.equal(isClosedByNotice(notices, '2027-02-06'), true)
  assert.equal(isClosedByNotice(notices, '2027-02-09'), false)
  assert.deepEqual(activeNotices(notices, '2027-02-06').map((n) => n.message), ['Tết', 'Parking'])
  assert.deepEqual(activeNotices(notices, '2027-02-09').map((n) => n.message), ['Parking', 'Late opening'])
  assert.deepEqual(activeNotices(null, '2027-02-09'), [])
  assert.equal(isClosedByNotice([{ kind: 'closure', message: '' }], '2027-02-09'), false, 'invalid notices never apply')
})

// ── Malformed data that bypassed Studio validation (API writes, scripts) ──

/** Values a raw API write could store anywhere in the hours or notices. */
const JUNK: unknown[] = [undefined, null, '', 'open', 0, 42, true, [], [null], {}, { foo: 1 }, [['09:00', '18:00']]]

test('malformed data never throws', () => {
  for (const value of JUNK) {
    const label = JSON.stringify(value) ?? 'undefined'
    assert.doesNotThrow(() => validateInterval(value), label)
    assert.doesNotThrow(() => validateDay(value), label)
    assert.doesNotThrow(() => validateDay({ state: 'open', intervals: value }), label)
    assert.doesNotThrow(() => validateDay({ state: 'open', intervals: [value] }), label)
    assert.doesNotThrow(() => validateOpeningHours(value), label)
    assert.doesNotThrow(() => publicSchedule(value), label)
    assert.doesNotThrow(() => publicSchedule(week(open(['09:00', '18:00']), { tue: value as never })), label)
    assert.doesNotThrow(() => validateNotice(value), label)
    assert.doesNotThrow(() => validateNotice({ kind: 'info', message: value, startDate: value, endDate: value }), label)
    assert.doesNotThrow(() => activeNotices(value, '2027-02-06'), label)
    assert.doesNotThrow(() => activeNotices([value], '2027-02-06'), label)
    assert.doesNotThrow(() => isClosedByNotice(value, '2027-02-06'), label)
  }
})

test('unrecognized day states are rejected, never read as closed', () => {
  for (const state of ['opne', 'OPEN', 'Closed', 1, true, {}]) {
    const day = { state, intervals: [{ opens: '09:00', closes: '18:00' }] }
    assert.ok(validateDay(day).length > 0, JSON.stringify(state))
    const hours = week(open(['09:00', '18:00']), { tue: day as never })
    assert.equal(publicSchedule(hours), null, `a week with state ${JSON.stringify(state)} fails closed`)
    assert.equal(validateOpeningHours(hours).filter(([d]) => d === 'tue').length, 1, 'one error, not a duplicate')
  }
  assert.ok(validateDay({ state: 'opne' }).length > 0, 'unknown state without intervals is still an error')
})

test('malformed days and intervals fail closed', () => {
  const base = week(open(['09:00', '18:00']))
  for (const tue of [
    'open',
    42,
    ['09:00', '18:00'],
    { state: 'open', intervals: 'all day' },
    { state: 'open', intervals: { opens: '09:00', closes: '18:00' } },
    { state: 'open', intervals: [null] },
    { state: 'open', intervals: [{ opens: '09:00', closes: '18:00' }, null] },
    { state: 'open', intervals: [{ opens: '09:00' }] },
    { state: 'open', intervals: [{ opens: 900, closes: 1800 }] },
    { state: 'open', intervals: [['09:00', '18:00']] },
    { state: 'closed', intervals: 'none' },
  ]) {
    assert.ok(validateDay(tue).length > 0, JSON.stringify(tue))
    assert.equal(publicSchedule({ ...base, tue } as never), null, JSON.stringify(tue))
  }
  for (const hours of ['confirmed', 42, true, [], [base]]) {
    assert.ok(validateOpeningHours(hours).length > 0, JSON.stringify(hours))
    assert.equal(publicSchedule(hours), null)
  }
  for (const status of ['Confirmed', 'CONFIRMED', true, 1, ['confirmed']]) {
    assert.equal(publicSchedule({ ...base, status } as never), null, `status ${JSON.stringify(status)}`)
  }
  assert.ok(publicSchedule(base), 'the well-formed week is still public')
})

test('unrecognized or malformed notices are never shown', () => {
  const today = '2027-02-06'
  for (const notice of [
    null,
    'Closed today',
    ['closure', 'Closed'],
    { kind: 'holiday', message: 'Closed for Tết' },
    { kind: 'Closure', message: 'Closed for Tết' },
    { kind: 1, message: 'Closed for Tết' },
    { kind: 'closure', message: 42 },
    { kind: 'closure', message: { text: 'Closed' } },
    { kind: 'closure', message: '   ' },
    { kind: 'closure', message: 'Closed', startDate: 20270206 },
    { kind: 'closure', message: 'Closed', endDate: { date: today } },
    { kind: 'closure', message: 'Closed', startDate: '2027-02-31' },
  ]) {
    assert.ok(validateNotice(notice).length > 0, JSON.stringify(notice))
    assert.deepEqual(activeNotices([notice], today), [], JSON.stringify(notice))
    assert.equal(isClosedByNotice([notice], today), false, JSON.stringify(notice))
  }
  for (const notices of ['closure', 42, { 0: { kind: 'closure', message: 'Closed' } }, true]) {
    assert.deepEqual(activeNotices(notices, today), [])
    assert.equal(isClosedByNotice(notices, today), false)
  }
})

test('valid notices still apply alongside malformed ones; invalid dates only match undated notices', () => {
  const closure = { _key: 'c', kind: 'closure' as const, message: 'Closed for Tết', startDate: '2027-02-05', endDate: '2027-02-08' }
  const undated = { _key: 'u', kind: 'info' as const, message: 'Ring the bell' }
  const mixed = [null, { kind: 'holiday', message: 'x' }, undated, 'junk', closure]
  assert.deepEqual(activeNotices(mixed, '2027-02-06').map((n) => n._key), ['c', 'u'])
  assert.equal(isClosedByNotice(mixed, '2027-02-06'), true)
  for (const date of ['', 'today', '2027-2-6', '2027-02-31']) {
    assert.deepEqual(activeNotices(mixed, date).map((n) => n._key), ['u'], date)
    assert.equal(noticeAppliesOn(closure, date), false, date)
  }
})
