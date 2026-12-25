import { defineType, defineField } from 'sanity'
import { HOME_LIMITS } from '../../../lib/home/sections'
import { requireImage } from '../../../sanity/imageValidation'

// Shared by the Homepage and Our Story (aboutPage). The eyebrow is a Homepage
// field (v0 design) and is hidden elsewhere.
export default defineType({
  name: 'hero',
  title: 'Phần mở đầu',
  type: 'object',
  fields: [
    defineField({
      name: 'eyebrow',
      title: 'Dòng giới thiệu nhỏ',
      type: 'string',
      description: `Không bắt buộc. Một dòng ngắn phía trên tiêu đề. Tối đa ${HOME_LIMITS.eyebrow} ký tự.`,
      hidden: ({ document }) => document?._type !== 'homePage',
      validation: (Rule) => Rule.max(HOME_LIMITS.eyebrow).error(`Tối đa ${HOME_LIMITS.eyebrow} ký tự.`),
    }),
    defineField({
      name: 'headline',
      title: 'Tiêu đề chính',
      type: 'string',
      description: `Bắt buộc. Tối đa ${HOME_LIMITS.heroHeadline} ký tự để không bị xuống dòng quá nhiều trên điện thoại.`,
      validation: (Rule) => [
        Rule.required().error('Nhập tiêu đề chính.'),
        Rule.max(HOME_LIMITS.heroHeadline).error(`Tối đa ${HOME_LIMITS.heroHeadline} ký tự.`),
      ],
    }),
    defineField({
      name: 'subheadline',
      title: 'Đoạn giới thiệu ngắn',
      type: 'string',
      description: `Không bắt buộc. Một câu ngắn dưới tiêu đề. Tối đa ${HOME_LIMITS.heroSubheadline} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.heroSubheadline).error(`Tối đa ${HOME_LIMITS.heroSubheadline} ký tự.`),
    }),
    defineField({
      name: 'image',
      title: 'Ảnh chính',
      type: 'imageWithAlt',
      description: 'Bắt buộc để xuất bản. Bản nháp vẫn lưu được khi chưa có ảnh.',
      validation: (Rule) => Rule.custom(requireImage),
    }),
    defineField({
      name: 'cta',
      title: 'Nút hành động',
      type: 'cta',
    }),
  ],
  preview: {
    select: {
      title: 'headline',
      media: 'image.asset.asset',
    },
  },
})
