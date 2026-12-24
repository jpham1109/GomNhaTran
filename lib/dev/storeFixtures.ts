/**
 * DEVELOPMENT-ONLY fixtures for reviewing shared-store rendering on /contact.
 *
 * Loaded by app/(site)/contact/page.tsx via `?fixture=<name>` only when
 * NODE_ENV !== 'production', through a dynamic import that production builds
 * eliminate. Never read by the data layer and never written to Sanity.
 *
 * Every name, address and number here is fictional and marked as an example;
 * none of it describes a real Gốm Nhà Trần location.
 *
 *   ?fixture=none   no eligible stores (after cutover: no locations shown)
 *   ?fixture=one    one store open to visitors
 *   ?fixture=all    every case below, through the real eligibility and order
 *                   (including malformed data that bypassed Studio validation)
 */

import { WEEKDAYS, vietnamDate, type OpeningHours } from '@/lib/stores/openingHours'
import { selectPublicStores, type PublicStore, type StoreRecord } from '@/lib/stores/stores'

const day = (offsetDays: number) => vietnamDate(new Date(Date.now() + offsetDays * 86_400_000))

const weekdaysWithLunch: OpeningHours = {
  status: 'confirmed',
  ...Object.fromEntries(
    WEEKDAYS.map((d) => [
      d,
      d === 'sun'
        ? { state: 'closed', intervals: [] }
        : { state: 'open', intervals: [{ opens: '08:00', closes: '12:00' }, { opens: '13:30', closes: '18:00' }] },
    ]),
  ),
}

const base: Omit<StoreRecord, '_id' | 'name' | 'slug' | 'displayOrder'> = {
  kind: 'boutique',
  areaLabel: 'Ví dụ, Hà Nội',
  address: 'Địa chỉ ví dụ (không có thật)',
  description: null,
  image: null,
  phone: null,
  directionsUrl: null,
  visitStatus: 'open',
  visitingNote: null,
  openingHours: weekdaysWithLunch,
  notices: null,
  websiteVisible: true,
  ownerConfirmed: true,
}

const RECORDS: StoreRecord[] = [
  {
    ...base,
    _id: 'fixture-open',
    name: 'Cửa hàng ví dụ A',
    slug: 'vi-du-a',
    displayOrder: 10,
    phone: '+84 00 0000 0000',
    directionsUrl: 'https://example.com/directions',
    notices: [
      { _key: 'n1', kind: 'info', message: 'Thông báo ví dụ không có ngày: luôn hiển thị.' },
      { _key: 'n2', kind: 'closure', message: 'Ví dụ: đóng cửa hôm nay (thông báo có ngày).', startDate: day(0), endDate: day(0) },
      { _key: 'n3', kind: 'closure', message: 'Ví dụ: đã hết hạn, không hiển thị.', startDate: day(-10), endDate: day(-3) },
      // Malformed (bypassed Studio validation): unknown kind, never shown.
      { _key: 'n4', kind: 'holiday' as never, message: 'Ví dụ: loại không hợp lệ, không hiển thị.' },
    ],
  },
  {
    ...base,
    _id: 'fixture-appointment',
    name: 'Xưởng ví dụ B',
    slug: 'vi-du-b',
    kind: 'studio',
    displayOrder: 20,
    visitStatus: 'appointment',
    visitingNote: 'Ví dụ: vui lòng hẹn trước vài ngày.',
  },
  {
    ...base,
    _id: 'fixture-private',
    name: 'Xưởng ví dụ C (không đón khách)',
    slug: 'vi-du-c',
    kind: 'studio',
    displayOrder: 30,
    visitStatus: 'private',
    address: 'Không được hiển thị',
    directionsUrl: 'https://example.com/not-shown',
  },
  {
    ...base,
    _id: 'fixture-unconfirmed-hours',
    name: 'Cửa hàng ví dụ D (giờ chưa xác nhận)',
    slug: 'vi-du-d',
    displayOrder: 40,
    openingHours: { ...weekdaysWithLunch, status: 'unconfirmed' },
  },
  {
    ...base,
    _id: 'fixture-temporarily-closed',
    name: 'Cửa hàng ví dụ E (tạm đóng cửa)',
    slug: 'vi-du-e',
    displayOrder: 50,
    visitStatus: 'temporarilyClosed',
  },
  {
    ...base,
    _id: 'fixture-changed-hours',
    name: 'Cửa hàng ví dụ F (đổi giờ, thứ tự không hợp lệ)',
    slug: 'vi-du-f',
    // Invalid order (negative): sorted after every valid one.
    displayOrder: -1,
    notices: [{ _key: 'h1', kind: 'changedHours', message: 'Ví dụ: chỉ mở 9:00 – 12:00.', startDate: day(0), endDate: day(1) }],
  },
  {
    ...base,
    _id: 'fixture-malformed-hours',
    name: 'Cửa hàng ví dụ G (giờ sai định dạng, thiếu thứ tự)',
    slug: 'vi-du-g',
    // Missing order: also after the valid ones; ties broken by name.
    displayOrder: null,
    // Unknown day state (bypassed Studio validation): no hours shown.
    openingHours: { ...weekdaysWithLunch, sun: { state: 'opne' as never, intervals: [] } },
  },
  // Never shown: hidden, unconfirmed, invalid slug.
  { ...base, _id: 'fixture-hidden', name: 'Ẩn', slug: 'an', displayOrder: 1, websiteVisible: false },
  { ...base, _id: 'fixture-unconfirmed', name: 'Chưa xác nhận', slug: 'chua-xac-nhan', displayOrder: 2, ownerConfirmed: false },
  { ...base, _id: 'fixture-bad-slug', name: 'Slug sai', slug: 'Slug Sai', displayOrder: 3 },
]

export function getStoreFixture(name: string): PublicStore[] | null {
  const stores = selectPublicStores(RECORDS)
  if (name === 'none') return []
  if (name === 'one') return stores.slice(0, 1)
  if (name === 'all') return stores
  return null
}
