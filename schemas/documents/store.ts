import { defineField, defineType } from 'sanity'
import { normalizeStoreSlug, STORE_SLUG_MAX_LENGTH } from '../../lib/stores/storeIds'
import {
  validateAddress,
  validateDirectionsUrl,
  validateDisplayOrder,
  validateOwnerConfirmed,
  validatePhone,
  validateSlug,
} from '../../sanity/storeValidation'

/**
 * A physical location of the business (boutique or studio), shared by every
 * page that shows stores (Contact after the locations cutover, the Homepage
 * store list, later the Footer).
 *
 * The site lists a store only when it is published, shown on the website,
 * confirmed by the owner and has a valid slug (lib/stores/stores.ts). Hours
 * are shown only when the store is open to visitors and its hours are
 * confirmed. New stores start hidden, unconfirmed and not open to visitors.
 */

export const STORE_KIND_TITLES = { boutique: 'Cửa hàng', studio: 'Xưởng gốm' } as const

export const VISIT_STATUS_TITLES = {
  open: 'Mở cửa đón khách',
  appointment: 'Chỉ theo lịch hẹn',
  temporarilyClosed: 'Tạm đóng cửa',
  private: 'Không đón khách tham quan',
} as const

const options = (titles: Record<string, string>) => Object.entries(titles).map(([value, title]) => ({ value, title }))

/** Safe defaults for a new store; `displayOrder` places it after the existing ones. */
export async function storeInitialValue(
  _params: unknown,
  context: { getClient: (options: { apiVersion: string }) => { fetch: (query: string) => Promise<unknown> } },
) {
  const max = await context.getClient({ apiVersion: '2025-02-19' }).fetch('math::max(*[_type == "store"].displayOrder)')
  return {
    kind: 'boutique',
    websiteVisible: false,
    ownerConfirmed: false,
    visitStatus: 'private',
    displayOrder: typeof max === 'number' && Number.isFinite(max) ? Math.floor(max) + 10 : 10,
    openingHours: { status: 'unconfirmed' },
  }
}

export default defineType({
  name: 'store',
  title: 'Địa điểm',
  type: 'document',
  groups: [
    { name: 'details', title: 'Thông tin', default: true },
    { name: 'visiting', title: 'Tham quan & giờ mở cửa' },
    { name: 'publishing', title: 'Hiển thị & xác nhận' },
  ],
  initialValue: storeInitialValue,
  fields: [
    // ── Details ────────────────────────────────────────────────────────────
    defineField({
      name: 'name',
      title: 'Tên địa điểm',
      type: 'string',
      group: 'details',
      validation: (Rule) => Rule.required().max(60),
    }),
    defineField({
      name: 'slug',
      title: 'Mã định danh',
      description:
        'Dùng cho liên kết đến địa điểm này (ví dụ /contact#store-bat-trang). Bấm "Generate" để tạo từ tên. Không đổi sau khi đã xuất bản.',
      type: 'slug',
      group: 'details',
      options: {
        source: 'name',
        maxLength: STORE_SLUG_MAX_LENGTH,
        slugify: (input: string) => normalizeStoreSlug(input),
      },
      validation: (Rule) => Rule.custom(validateSlug),
    }),
    defineField({
      name: 'kind',
      title: 'Loại địa điểm',
      type: 'string',
      group: 'details',
      options: { list: options(STORE_KIND_TITLES), layout: 'radio', direction: 'horizontal' },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'areaLabel',
      title: 'Khu vực',
      description: 'Một dòng ngắn, ví dụ "Bát Tràng, Hà Nội". Dùng trong danh sách tóm tắt.',
      type: 'string',
      group: 'details',
      validation: (Rule) => Rule.max(60),
    }),
    defineField({
      name: 'address',
      title: 'Địa chỉ',
      description:
        'Bắt buộc với địa điểm đón khách. Địa điểm "Không đón khách tham quan" không được nhập địa chỉ: mọi thông tin đã xuất bản đều công khai.',
      type: 'text',
      rows: 3,
      group: 'details',
      validation: (Rule) => Rule.custom((value: string | undefined, context) => validateAddress(value, context.document as never)),
    }),
    defineField({
      name: 'description',
      title: 'Giới thiệu',
      type: 'text',
      rows: 4,
      group: 'details',
      validation: (Rule) => Rule.max(600),
    }),
    defineField({
      name: 'image',
      title: 'Ảnh',
      type: 'imageWithAlt',
      group: 'details',
    }),
    defineField({
      name: 'phone',
      title: 'Số điện thoại của địa điểm',
      description: 'Không bắt buộc. Chỉ dùng số điện thoại công khai của cơ sở.',
      type: 'string',
      group: 'details',
      validation: (Rule) => Rule.custom(validatePhone),
    }),
    defineField({
      name: 'directionsUrl',
      title: 'Liên kết chỉ đường',
      description: 'Ví dụ liên kết Google Maps (https://…).',
      type: 'url',
      group: 'details',
      validation: (Rule) =>
        Rule.custom((value: string | undefined, context) => validateDirectionsUrl(value, context.document as never)),
    }),

    // ── Visiting ───────────────────────────────────────────────────────────
    defineField({
      name: 'visitStatus',
      title: 'Tình trạng đón khách',
      description: 'Giờ mở cửa chỉ hiển thị khi chọn "Mở cửa đón khách".',
      type: 'string',
      group: 'visiting',
      options: { list: options(VISIT_STATUS_TITLES), layout: 'radio' },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'visitingNote',
      title: 'Hướng dẫn tham quan',
      description: 'Ví dụ: cách đặt lịch hẹn, lối vào, chỗ để xe.',
      type: 'text',
      rows: 3,
      group: 'visiting',
      validation: (Rule) => Rule.max(400),
    }),
    defineField({
      name: 'openingHours',
      title: 'Giờ mở cửa',
      type: 'openingHours',
      group: 'visiting',
    }),
    defineField({
      name: 'notices',
      title: 'Thông báo (ngày lễ, Tết…)',
      type: 'array',
      of: [{ type: 'storeNotice' }],
      group: 'visiting',
    }),

    // ── Publishing ─────────────────────────────────────────────────────────
    defineField({
      name: 'websiteVisible',
      title: 'Hiển thị trên website',
      description: 'Tắt để ẩn địa điểm khỏi website mà không xóa thông tin.',
      type: 'boolean',
      group: 'publishing',
    }),
    defineField({
      name: 'ownerConfirmed',
      title: 'Chủ cơ sở đã xác nhận thông tin',
      description: 'Bắt buộc trước khi xuất bản. Chỉ đánh dấu khi tên, địa chỉ, giờ mở cửa và cách tham quan đều chính xác.',
      type: 'boolean',
      group: 'publishing',
      validation: (Rule) => Rule.custom(validateOwnerConfirmed),
    }),
    defineField({
      name: 'displayOrder',
      title: 'Thứ tự hiển thị',
      description: 'Số nhỏ hiển thị trước. Dùng chung cho mọi trang có danh sách địa điểm.',
      type: 'number',
      group: 'publishing',
      validation: (Rule) => Rule.custom(validateDisplayOrder),
    }),
  ],
  orderings: [
    {
      title: 'Thứ tự hiển thị',
      name: 'displayOrderAsc',
      by: [
        { field: 'displayOrder', direction: 'asc' },
        { field: 'name', direction: 'asc' },
      ],
    },
  ],
  preview: {
    select: {
      name: 'name',
      kind: 'kind',
      areaLabel: 'areaLabel',
      websiteVisible: 'websiteVisible',
      ownerConfirmed: 'ownerConfirmed',
      media: 'image.asset',
    },
    prepare: ({ name, kind, areaLabel, websiteVisible, ownerConfirmed, media }) => ({
      title: name || 'Địa điểm chưa có tên',
      subtitle: [
        STORE_KIND_TITLES[kind as keyof typeof STORE_KIND_TITLES],
        areaLabel,
        websiteVisible ? null : 'Ẩn',
        ownerConfirmed ? null : 'Chưa xác nhận',
      ]
        .filter(Boolean)
        .join(' · '),
      media,
    }),
  },
})
