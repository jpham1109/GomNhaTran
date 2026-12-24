import { defineField, defineType } from 'sanity'
import { MAX_INTERVALS_PER_DAY } from '../../../lib/stores/openingHours'
import { validateDayHours } from '../../../sanity/storeValidation'

export default defineType({
  name: 'dayHours',
  title: 'Giờ trong ngày',
  type: 'object',
  options: { columns: 1 },
  fields: [
    defineField({
      name: 'state',
      title: 'Trạng thái',
      type: 'string',
      options: {
        list: [
          { title: 'Mở cửa', value: 'open' },
          { title: 'Đóng cửa', value: 'closed' },
        ],
        layout: 'radio',
        direction: 'horizontal',
      },
    }),
    defineField({
      name: 'intervals',
      title: 'Khung giờ mở cửa',
      description: `Tối đa ${MAX_INTERVALS_PER_DAY} khung giờ, theo thứ tự thời gian (ví dụ nghỉ trưa: 8:00–12:00 và 13:30–18:00).`,
      type: 'array',
      of: [{ type: 'openingInterval' }],
      // Hidden unless the day is open; any leftover intervals still fail validation.
      hidden: ({ parent }) => parent?.state !== 'open' && !parent?.intervals?.length,
    }),
  ],
  validation: (Rule) => Rule.custom(validateDayHours),
})
