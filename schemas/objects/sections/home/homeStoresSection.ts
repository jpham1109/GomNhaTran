import { defineType, defineField } from 'sanity'
import { HOME_LIMITS } from '../../../../lib/home/sections'

// Homepage stores section: editorial text only. Store names, addresses, hours,
// notices and contact details come from the shared Store documents through
// getStores() (lib/sanity/queries.ts); store-kind labels, the contact link
// label and its destination (storeLinkTargets()) are set by the application.
export default defineType({
  name: 'homeStoresSection',
  title: 'Cửa hàng',
  type: 'object',
  description: 'Danh sách cửa hàng lấy tự động từ mục "Cửa hàng & Liên hệ"; ở đây chỉ nhập phần giới thiệu.',
  fields: [
    defineField({
      name: 'eyebrow',
      title: 'Dòng giới thiệu nhỏ',
      type: 'string',
      description: `Không bắt buộc. Tối đa ${HOME_LIMITS.eyebrow} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.eyebrow).error(`Tối đa ${HOME_LIMITS.eyebrow} ký tự.`),
    }),
    defineField({
      name: 'title',
      title: 'Tiêu đề',
      type: 'string',
      description: `Tối đa ${HOME_LIMITS.title} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.title).error(`Tối đa ${HOME_LIMITS.title} ký tự.`),
    }),
    defineField({
      name: 'intro',
      title: 'Đoạn giới thiệu',
      type: 'text',
      rows: 3,
      description: `Không bắt buộc. Tối đa ${HOME_LIMITS.intro} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.intro).error(`Tối đa ${HOME_LIMITS.intro} ký tự.`),
    }),
    defineField({
      name: 'image',
      title: 'Ảnh',
      type: 'imageWithAlt',
      description: 'Không bắt buộc. Một ảnh rộng phía trên phần cửa hàng.',
    }),
  ],
})
