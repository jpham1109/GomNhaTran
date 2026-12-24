import { defineField, defineType } from 'sanity'
import { CLOSING_TIME_OPTIONS, OPENING_TIME_OPTIONS, formatInterval } from '../../../lib/stores/openingHours'

export default defineType({
  name: 'openingInterval',
  title: 'Khung giờ',
  type: 'object',
  fields: [
    defineField({
      name: 'opens',
      title: 'Mở cửa',
      type: 'string',
      options: { list: OPENING_TIME_OPTIONS, layout: 'dropdown' },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'closes',
      title: 'Đóng cửa',
      type: 'string',
      description: '24:00 nghĩa là đóng cửa lúc nửa đêm.',
      options: { list: CLOSING_TIME_OPTIONS, layout: 'dropdown' },
      validation: (Rule) => Rule.required(),
    }),
  ],
  preview: {
    select: { opens: 'opens', closes: 'closes' },
    prepare: ({ opens, closes }) => ({ title: opens && closes ? formatInterval({ opens, closes }) : 'Khung giờ chưa đầy đủ' }),
  },
})
