/**
 * DEVELOPMENT-ONLY fixtures for reviewing the Homepage rendering on `/`.
 *
 * Loaded by app/(site)/page.tsx only when NODE_ENV !== 'production', through a
 * dynamic import that production builds eliminate (production never reads
 * searchParams). Never read by the data layer and never written to Sanity.
 * A fixture replaces the document, stores and page availability, whatever
 * HOMEPAGE_SOURCE says, and goes through the real view model and policies.
 *
 * Every text, name and address is fictional and marked "ví dụ" (example);
 * images are generated SVG placeholders (data URLs), not photographs. Nothing
 * here describes a real Gốm Nhà Trần location, and no store is presented as
 * the real studio.
 *
 *   /?fixture=<document>&stores=<set>&contact=on|off&locations=contactPage|stores
 *
 * Documents (HOME_FIXTURES): missing, hero-incomplete, hero-invalid,
 * hero-only, complete, optional-incomplete, optional-invalid, images-none,
 * images-mixed, cta-hidden, cta-unsafe, cta-external, cta-contact,
 * hero-light, hero-dark, hero-busy, long-vi.
 * Stores: none, one, many (default), through the real eligibility rules —
 * `many` includes hidden and unconfirmed records that must not appear.
 * contact=off: the Contact page is unpublished (no store links, no buttons
 * to it). locations=stores previews store links after the locations cutover.
 */

import { WEEKDAYS, vietnamDate, type DayHours, type OpeningHours } from '@/lib/stores/openingHours'
import { selectPublicStores, type PublicStore, type StoreRecord } from '@/lib/stores/stores'
import type { LocationsSource } from '@/lib/contact/contentSources'
import type { PageAvailability, SanityCta, SanityHomePage, SanityImageSlot } from '@/lib/sanity/types'

// ── Placeholder images ─────────────────────────────────────────────────────

type Tone = 'light' | 'dark' | 'busy' | 'warm'

function svgImage(label: string, width: number, height: number, tone: Tone = 'warm'): string {
  const fills: Record<Tone, string> = {
    light: '<rect width="100%" height="100%" fill="#FBFAF7"/><circle cx="70%" cy="40%" r="22%" fill="#F1ECE4"/>',
    dark: '<rect width="100%" height="100%" fill="#0B0B0B"/><circle cx="70%" cy="40%" r="22%" fill="#1C1A18"/>',
    busy:
      '<defs><pattern id="p" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">' +
      '<rect width="12" height="24" fill="#000"/><rect x="12" width="12" height="24" fill="#FFF"/></pattern></defs>' +
      '<rect width="100%" height="100%" fill="url(#p)"/><circle cx="30%" cy="60%" r="18%" fill="#8C3B2A"/><circle cx="60%" cy="35%" r="14%" fill="#4C6A2E"/>',
    warm: '<rect width="100%" height="100%" fill="#D9C7B3"/><circle cx="68%" cy="42%" r="24%" fill="#B88A6A"/><rect y="78%" width="100%" height="22%" fill="#8A684B"/>',
  }
  const text = tone === 'dark' ? '#F1E6DA' : '#3A2F2A'
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `${fills[tone]}<text x="50%" y="92%" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(width / 28)}" fill="${text}">${label}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const image = (label: string, width: number, height: number, tone?: Tone): SanityImageSlot => ({
  url: svgImage(`${label} (ví dụ ${width}×${height})`, width, height, tone),
  alt: `Ảnh ví dụ: ${label}`,
  caption: null,
})

const portrait = (label: string, tone?: Tone) => image(label, 1200, 1500, tone)
const landscape = (label: string, tone?: Tone) => image(label, 2400, 1500, tone)
const square = (label: string, tone?: Tone) => image(label, 1200, 1200, tone)
const noUpload = (alt: string): SanityImageSlot => ({ url: null, alt, caption: null })

// ── CTAs ───────────────────────────────────────────────────────────────────

const cta = (label: string, link: Partial<SanityCta['link']>): SanityCta => ({
  label,
  link: { linkType: 'internal', internalLink: null, page: null, href: null, ...link },
})

const CTAS = {
  contact: cta('Ghé cửa hàng', { internalLink: { _type: 'contactPage', slug: null } }),
  hidden: cta('Câu chuyện (ẩn)', { internalLink: { _type: 'aboutPage', slug: null } }),
  unsafe: cta('Không an toàn', { linkType: 'external', href: 'javascript:alert(1)' }),
  external: cta('Instagram (ví dụ)', { linkType: 'external', href: 'https://example.com/instagram' }),
}

// ── Documents ──────────────────────────────────────────────────────────────

const hero = (overrides: Partial<NonNullable<SanityHomePage['hero']>> = {}): NonNullable<SanityHomePage['hero']> => ({
  eyebrow: 'Bát Tràng · ví dụ',
  headline: 'Gốm làm bằng tay, ví dụ',
  subheadline: 'Nội dung ví dụ: lời giới thiệu ngắn về xưởng gốm gia đình.',
  image: landscape('Phần mở đầu'),
  cta: CTAS.contact,
  ...overrides,
})

const story: NonNullable<SanityHomePage['aboutTeaser']> = {
  eyebrow: 'Câu chuyện · ví dụ',
  headline: 'Ba thế hệ bên bàn xoay (ví dụ)',
  body:
    'Đoạn ví dụ thứ nhất về lịch sử của gia đình và nghề gốm.\n\n' +
    'Đoạn ví dụ thứ hai.\nDòng này nằm trong cùng một đoạn.',
  image: portrait('Câu chuyện'),
  detailImage: square('Chi tiết'),
}

const stage = (key: string, title: string, body: string | null, img: SanityImageSlot | null) => ({ _key: key, title, body, image: img })

const craft: NonNullable<SanityHomePage['craftProcess']> = {
  eyebrow: 'Quy trình · ví dụ',
  title: 'Từ đất đến men (ví dụ)',
  intro: 'Giới thiệu ví dụ về các công đoạn làm gốm.',
  stages: [
    stage('s1', 'Nhào đất', 'Mô tả ví dụ của công đoạn.', portrait('Nhào đất')),
    stage('s2', 'Vuốt gốm', 'Mô tả ví dụ của công đoạn.', portrait('Vuốt gốm')),
    stage('s3', 'Vẽ hoa văn', 'Mô tả ví dụ của công đoạn.', portrait('Vẽ hoa văn')),
    stage('s4', 'Nung', 'Mô tả ví dụ của công đoạn.', portrait('Nung')),
  ],
}

const statement: NonNullable<SanityHomePage['brandStatement']> = {
  quote: '“Câu trích dẫn ví dụ: gốm giữ lại ký ức của bàn tay.”',
  attribution: 'Gia đình ví dụ',
}

const storesSection: NonNullable<SanityHomePage['storesSection']> = {
  eyebrow: 'Ghé thăm · ví dụ',
  title: 'Cửa hàng của chúng tôi (ví dụ)',
  intro: 'Giới thiệu ví dụ cho phần cửa hàng.',
  image: landscape('Cửa hàng'),
}

const doc = (overrides: Partial<SanityHomePage> = {}): SanityHomePage => ({
  hero: hero(),
  aboutTeaser: story,
  craftProcess: craft,
  brandStatement: statement,
  storesSection,
  seo: null,
  ...overrides,
})

const heroOnly = (heroOverrides: Partial<NonNullable<SanityHomePage['hero']>> = {}) =>
  doc({ hero: hero(heroOverrides), aboutTeaser: null, craftProcess: null, brandStatement: null, storesSection: null })

// Natural Vietnamese text close to each limit (lib/home/sections.ts HOME_LIMITS);
// lengths are checked in lib/dev/homeFixtures.test.ts.
export const LONG = {
  eyebrow: 'Làng gốm Bát Tràng · Gia Lâm · ví dụ',
  headline: 'Những chiếc bình được nặn, vẽ và nung bằng tay ở Bát Tràng',
  subheadline: 'Ví dụ: mỗi sản phẩm được người thợ trong gia đình tự tay nặn, vẽ, tráng men và nung trong lò truyền thống.',
  title: 'Những công đoạn thủ công truyền qua nhiều thế hệ (ví dụ)',
  intro:
    'Ví dụ: đất sét được chọn kỹ, nhào nhuyễn, vuốt trên bàn xoay, phơi khô, vẽ hoa văn, tráng men rồi nung ở nhiệt độ cao trong nhiều giờ liền để có màu men ưng ý.',
  stageTitle: 'Tráng men và phơi khô trong bóng râm',
  stageBody:
    'Ví dụ: người thợ nhúng sản phẩm vào men, để ráo, sửa lại những chỗ men chưa đều, rồi xếp từng chiếc lên giá phơi trong bóng râm vài ngày trước khi đưa vào lò nung.',
  quote:
    'Ví dụ: mỗi chiếc bình mang theo hơi ấm của bàn tay người thợ, màu của đất làng và sự kiên nhẫn của những người đã giữ nghề qua nhiều thế hệ ở làng gốm ven sông Hồng.',
  attribution: 'Gia đình ví dụ ở làng gốm Bát Tràng, Gia Lâm, Hà Nội',
  cta: 'Ghé thăm các cửa hàng ví dụ',
  storyBody: [1, 2, 3, 4]
    .map((i) => `Đoạn ví dụ ${i}: câu chuyện của gia đình bắt đầu từ một lò gốm nhỏ ven sông Hồng, nơi ông bà nặn những sản phẩm đầu tiên cho làng.`)
    .join('\n\n'),
}

const DOCUMENTS: Record<string, SanityHomePage | null> = {
  missing: null,
  'hero-incomplete': doc({ hero: hero({ image: null }) }),
  'hero-invalid': doc({ hero: hero({ image: { ...landscape('Không có mô tả'), alt: null } }) }),
  'hero-only': heroOnly(),
  complete: doc(),
  'optional-incomplete': doc({
    aboutTeaser: { ...story, body: '   ' },
    craftProcess: { ...craft, stages: craft.stages!.slice(0, 1) },
    brandStatement: { quote: null, attribution: 'Chỉ có tên, không có câu trích dẫn' },
    storesSection: { ...storesSection, title: '  ' },
  }),
  'optional-invalid': doc({
    aboutTeaser: { ...story, headline: 'x'.repeat(61) },
    craftProcess: { ...craft, stages: [...craft.stages!, stage('s5', 'Thêm', null, { ...portrait('Thiếu mô tả'), alt: '' })] },
    brandStatement: { quote: 'x'.repeat(201), attribution: null },
    storesSection: { ...storesSection, image: { ...landscape('Thiếu mô tả'), alt: null } },
  }),
  // No optional images: story without a detail image, text-only craft cards, no stores image.
  'images-none': doc({
    aboutTeaser: { ...story, eyebrow: '  ', detailImage: noUpload('Chưa tải ảnh lên') },
    craftProcess: { ...craft, intro: null, stages: craft.stages!.slice(0, 3).map((s) => ({ ...s, image: null })) },
    storesSection: { ...storesSection, image: null, intro: ' ' },
  }),
  // Some stage images (the rest show the seal); portrait, landscape and square sources in every frame.
  'images-mixed': doc({
    hero: hero({ image: portrait('Ảnh dọc trong khung ngang') }),
    aboutTeaser: { ...story, image: landscape('Ảnh ngang trong khung dọc'), detailImage: portrait('Ảnh dọc') },
    craftProcess: {
      ...craft,
      stages: [
        stage('m1', 'Có ảnh dọc', null, portrait('Ảnh dọc')),
        stage('m2', 'Không có ảnh', 'Khung giữ chỗ với con dấu.', null),
        stage('m3', 'Có ảnh ngang', null, landscape('Ảnh ngang')),
        stage('m4', 'Có ảnh vuông', null, square('Ảnh vuông')),
        stage('m5', 'Không có ảnh', null, noUpload('Chưa tải ảnh lên')),
      ],
    },
    storesSection: { ...storesSection, image: portrait('Ảnh dọc trong dải ngang') },
  }),
  'cta-hidden': heroOnly({ cta: CTAS.hidden }),
  'cta-unsafe': heroOnly({ cta: CTAS.unsafe }),
  'cta-external': heroOnly({ cta: CTAS.external }),
  'cta-contact': heroOnly({ cta: CTAS.contact }),
  // Hero legibility over the owner's photographs (hero scrim from lg).
  'hero-light': heroOnly({ image: landscape('Nền sáng', 'light') }),
  'hero-dark': heroOnly({ image: landscape('Nền tối', 'dark') }),
  'hero-busy': heroOnly({ image: landscape('Nền nhiều chi tiết', 'busy') }),
  // Every field at its limit, in Vietnamese, with the maximum of 8 stages.
  'long-vi': doc({
    hero: hero({ eyebrow: LONG.eyebrow, headline: LONG.headline, subheadline: LONG.subheadline, cta: cta(LONG.cta, { internalLink: { _type: 'contactPage', slug: null } }) }),
    aboutTeaser: { ...story, eyebrow: LONG.eyebrow, headline: LONG.title, body: LONG.storyBody },
    craftProcess: {
      eyebrow: LONG.eyebrow,
      title: LONG.title,
      intro: LONG.intro,
      stages: Array.from({ length: 8 }, (_, i) => stage(`l${i}`, LONG.stageTitle, LONG.stageBody, i % 3 === 2 ? null : portrait(`Công đoạn ${i + 1}`))),
    },
    brandStatement: { quote: LONG.quote, attribution: LONG.attribution },
    storesSection: { ...storesSection, eyebrow: LONG.eyebrow, title: LONG.title, intro: LONG.intro },
  }),
}

export const HOME_FIXTURES = Object.keys(DOCUMENTS)

// ── Stores ─────────────────────────────────────────────────────────────────

const day = (offsetDays: number) => vietnamDate(new Date(Date.now() + offsetDays * 86_400_000))
const open = (...intervals: [string, string][]): DayHours => ({ state: 'open', intervals: intervals.map(([opens, closes]) => ({ opens, closes })) })
const closed: DayHours = { state: 'closed', intervals: [] }
const week = (hours: (d: (typeof WEEKDAYS)[number]) => DayHours, status: 'confirmed' | 'unconfirmed' = 'confirmed'): OpeningHours => ({
  status,
  ...Object.fromEntries(WEEKDAYS.map((d) => [d, hours(d)])),
})

const record = (overrides: Partial<StoreRecord> & Pick<StoreRecord, '_id' | 'name' | 'slug' | 'displayOrder'>): StoreRecord => ({
  kind: 'boutique',
  areaLabel: 'Khu ví dụ, Hà Nội',
  address: 'Địa chỉ ví dụ (không có thật)',
  description: null,
  image: null,
  phone: null,
  directionsUrl: null,
  visitStatus: 'open',
  visitingNote: null,
  openingHours: week(() => open(['08:00', '18:00'])),
  notices: null,
  websiteVisible: true,
  ownerConfirmed: true,
  ...overrides,
})

const STORE_RECORDS: StoreRecord[] = [
  record({ _id: 'h-daily', name: 'Cửa hàng ví dụ A (giờ giống nhau mỗi ngày)', slug: 'vi-du-a', displayOrder: 10 }),
  record({
    _id: 'h-intervals',
    name: 'Cửa hàng ví dụ B (nghỉ trưa, Chủ Nhật đóng)',
    slug: 'vi-du-b',
    displayOrder: 20,
    openingHours: week((d) => (d === 'sun' ? closed : open(['08:00', '12:00'], ['13:30', '18:00']))),
    notices: [{ _key: 'c', kind: 'changedHours', message: 'Ví dụ: hôm nay chỉ mở 9:00 – 12:00.', startDate: day(0), endDate: day(1) }],
  }),
  record({
    _id: 'h-closure',
    name: 'Cửa hàng ví dụ C (đóng cửa hôm nay)',
    slug: 'vi-du-c',
    displayOrder: 30,
    notices: [
      { _key: 'x', kind: 'closure', message: 'Ví dụ: nghỉ lễ.', startDate: day(0), endDate: day(2) },
      { _key: 'i', kind: 'info', message: 'Ví dụ: thông báo thông tin, chỉ hiện ở trang Liên hệ.' },
    ],
  }),
  record({ _id: 'h-unconfirmed-hours', name: 'Cửa hàng ví dụ D (giờ chưa xác nhận)', slug: 'vi-du-d', displayOrder: 40, openingHours: week(() => open(['08:00', '18:00']), 'unconfirmed') }),
  record({ _id: 'h-temp-closed', name: 'Cửa hàng ví dụ E (tạm đóng cửa)', slug: 'vi-du-e', displayOrder: 50, visitStatus: 'temporarilyClosed' }),
  record({ _id: 'h-appointment', name: 'Xưởng ví dụ F (hẹn trước)', slug: 'vi-du-f', kind: 'studio', displayOrder: 60, visitStatus: 'appointment' }),
  record({
    _id: 'h-private',
    name: 'Xưởng ví dụ G (không đón khách)',
    slug: 'vi-du-g',
    kind: 'studio',
    displayOrder: 70,
    visitStatus: 'private',
    address: 'Không được hiển thị',
    directionsUrl: 'https://example.com/not-shown',
  }),
  // Never shown: hidden, not confirmed by the owner.
  record({ _id: 'h-hidden', name: 'Ẩn (không được hiển thị)', slug: 'an', displayOrder: 1, websiteVisible: false }),
  record({ _id: 'h-unconfirmed', name: 'Chưa xác nhận (không được hiển thị)', slug: 'chua-xac-nhan', displayOrder: 2, ownerConfirmed: false }),
]

function storeSet(name: string | null): PublicStore[] {
  const stores = selectPublicStores(STORE_RECORDS)
  if (name === 'none') return []
  if (name === 'one') return stores.slice(0, 1)
  return stores
}

export type HomeFixture = {
  page: SanityHomePage | null
  stores: PublicStore[]
  availability: PageAvailability
  locationsSource: LocationsSource
}

export function getHomeFixture(
  name: string,
  { stores, contact, locations }: { stores: string | null; contact: string | null; locations: string | null },
): HomeFixture | null {
  if (!Object.hasOwn(DOCUMENTS, name)) return null
  return {
    page: DOCUMENTS[name],
    stores: storeSet(stores),
    availability: { contactPage: contact !== 'off', aboutPage: true },
    locationsSource: locations === 'stores' ? 'stores' : 'contactPage',
  }
}
