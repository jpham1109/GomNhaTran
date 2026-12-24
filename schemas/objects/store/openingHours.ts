import { defineField, defineType } from 'sanity'
import { WEEKDAYS, WEEKDAY_LABELS_VI } from '../../../lib/stores/openingHours'
import { validateOpeningHoursCompleteness } from '../../../sanity/storeValidation'

export default defineType({
  name: 'openingHours',
  title: 'Giờ mở cửa',
  type: 'object',
  fields: [
    defineField({
      name: 'status',
      title: 'Tình trạng giờ mở cửa',
      description:
        'Giờ mở cửa chỉ hiển thị trên website khi đã xác nhận, cả bảy ngày đã được chọn và địa điểm đang mở cửa đón khách.',
      type: 'string',
      options: {
        list: [
          { title: 'Chưa xác nhận (không hiển thị)', value: 'unconfirmed' },
          { title: 'Đã xác nhận', value: 'confirmed' },
        ],
        layout: 'radio',
      },
      initialValue: 'unconfirmed',
      validation: (Rule) => Rule.required(),
    }),
    ...WEEKDAYS.map((day) => defineField({ name: day, title: WEEKDAY_LABELS_VI[day], type: 'dayHours' })),
  ],
  validation: (Rule) => Rule.custom(validateOpeningHoursCompleteness),
})
