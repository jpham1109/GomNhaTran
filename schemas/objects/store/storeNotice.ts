import { defineField, defineType } from 'sanity'
import { MAX_NOTICE_LENGTH } from '../../../lib/stores/openingHours'
import { validateStoreNotice } from '../../../sanity/storeValidation'

const KIND_TITLES: Record<string, string> = {
  closure: 'Đóng cửa',
  changedHours: 'Thay đổi giờ mở cửa',
  info: 'Thông tin',
}

export default defineType({
  name: 'storeNotice',
  title: 'Thông báo',
  type: 'object',
  fields: [
    defineField({
      name: 'kind',
      title: 'Loại thông báo',
      description: '"Đóng cửa" thay thế giờ mở cửa thông thường trong những ngày được chọn.',
      type: 'string',
      options: {
        list: Object.entries(KIND_TITLES).map(([value, title]) => ({ value, title })),
        layout: 'radio',
        direction: 'horizontal',
      },
    }),
    defineField({
      name: 'message',
      title: 'Nội dung',
      type: 'text',
      rows: 2,
      description: `Tối đa ${MAX_NOTICE_LENGTH} ký tự, ví dụ lịch nghỉ Tết.`,
    }),
    defineField({
      name: 'startDate',
      title: 'Từ ngày',
      description: 'Để trống nếu áp dụng ngay. Tính theo giờ Việt Nam, bao gồm cả ngày này.',
      type: 'date',
    }),
    defineField({
      name: 'endDate',
      title: 'Đến hết ngày',
      description: 'Để trống nếu không có ngày kết thúc. Bao gồm cả ngày này.',
      type: 'date',
    }),
  ],
  validation: (Rule) => Rule.custom(validateStoreNotice),
  preview: {
    select: { kind: 'kind', message: 'message', startDate: 'startDate', endDate: 'endDate' },
    prepare: ({ kind, message, startDate, endDate }) => ({
      title: message || 'Thông báo chưa có nội dung',
      subtitle: [KIND_TITLES[kind] ?? 'Chưa chọn loại', startDate || endDate ? `${startDate ?? '…'} → ${endDate ?? '…'}` : 'Luôn hiển thị']
        .join(' · '),
    }),
  },
})
