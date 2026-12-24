import { defineType, defineField } from 'sanity'
import { HOME_LIMITS } from '../../../../lib/home/sections'

// Homepage brand statement (v0). Optional: shown once it has a quote. Its
// accessible section label is set by the application, not the CMS.
export default defineType({
  name: 'homeBrandStatement',
  title: 'Thông điệp thương hiệu',
  type: 'object',
  fields: [
    defineField({
      name: 'quote',
      title: 'Câu trích dẫn',
      type: 'text',
      rows: 3,
      description: `Một câu ngắn thể hiện tinh thần của Gốm Nhà Trần (không cần dấu ngoặc kép). Tối đa ${HOME_LIMITS.quote} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.quote).error(`Tối đa ${HOME_LIMITS.quote} ký tự.`),
    }),
    defineField({
      name: 'attribution',
      title: 'Người nói / nguồn',
      type: 'string',
      description: `Không bắt buộc. Tối đa ${HOME_LIMITS.attribution} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.attribution).error(`Tối đa ${HOME_LIMITS.attribution} ký tự.`),
    }),
  ],
})
