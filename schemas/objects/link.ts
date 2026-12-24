import { defineType, defineField } from 'sanity'
import { SITE_PAGES } from '../../lib/links/sitePages'
import { validateLinkTarget, validateLinkType } from '../../sanity/ctaValidation'
import type { ValidationContextLike } from '../../sanity/validationPaths'

// Only the selected link type's destination counts; the others are hidden and
// ignored (sanity/ctaValidation.ts). Inside a button the destination is
// required only when the button has a label; in navigation, always.
export default defineType({
  name: 'link',
  title: 'Liên kết',
  type: 'object',
  fields: [
    defineField({
      name: 'linkType',
      title: 'Loại đích đến',
      type: 'string',
      options: {
        list: [
          { title: 'Trang trong website', value: 'internal' },
          { title: 'Trang cố định', value: 'page' },
          { title: 'Liên kết ngoài', value: 'external' },
        ],
        layout: 'radio',
      },
      initialValue: 'internal',
      validation: (Rule) => Rule.custom((value, context) => validateLinkType(value, context as ValidationContextLike)),
    }),
    defineField({
      name: 'internalLink',
      title: 'Trang trong website',
      type: 'reference',
      to: [
        { type: 'product' },
        { type: 'collection' },
        { type: 'aboutPage' },
        { type: 'contactPage' },
      ],
      hidden: ({ parent }) => parent?.linkType !== 'internal',
      validation: (Rule) =>
        Rule.custom((value, context) => validateLinkTarget('internal')(value, context as ValidationContextLike)),
    }),
    defineField({
      name: 'page',
      title: 'Trang cố định',
      type: 'string',
      description: 'Một trang cố định của website; dùng được ngay cả khi chưa có tài liệu nào được xuất bản.',
      options: {
        list: Object.entries(SITE_PAGES).map(([value, { title }]) => ({ title, value })),
        layout: 'radio',
      },
      hidden: ({ parent }) => parent?.linkType !== 'page',
      validation: (Rule) =>
        Rule.custom((value, context) => validateLinkTarget('page')(value, context as ValidationContextLike)),
    }),
    defineField({
      name: 'href',
      title: 'Địa chỉ liên kết ngoài',
      type: 'url',
      description: 'Địa chỉ đầy đủ, bắt đầu bằng https://',
      hidden: ({ parent }) => parent?.linkType !== 'external',
      validation: (Rule) =>
        Rule.custom((value, context) => validateLinkTarget('external')(value, context as ValidationContextLike)),
    }),
  ],
})
