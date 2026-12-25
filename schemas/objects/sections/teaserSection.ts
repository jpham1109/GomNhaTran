import { defineType, defineField } from 'sanity'
import { INTERNAL_LINK_TYPES } from '../../../lib/links/cta'
import { HOME_LIMITS } from '../../../lib/home/sections'

// The Homepage story teaser (stored as `aboutTeaser`). Every field is optional
// on its own; the section shows once it has a title, text and an image
// (lib/home/sections.ts), otherwise the Studio shows a warning.
export default defineType({
  name: 'teaserSection',
  title: 'Giới thiệu câu chuyện',
  type: 'object',
  fields: [
    defineField({
      name: 'eyebrow',
      title: 'Dòng giới thiệu nhỏ',
      type: 'string',
      description: `Không bắt buộc. Tối đa ${HOME_LIMITS.eyebrow} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.eyebrow).error(`Tối đa ${HOME_LIMITS.eyebrow} ký tự.`),
    }),
    defineField({
      name: 'headline',
      title: 'Tiêu đề',
      type: 'string',
      description: `Tối đa ${HOME_LIMITS.title} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.title).error(`Tối đa ${HOME_LIMITS.title} ký tự.`),
    }),
    defineField({
      name: 'body',
      title: 'Nội dung',
      type: 'text',
      rows: 6,
      description: `Một vài đoạn ngắn kể về gia đình và nghề gốm. Cách các đoạn bằng một dòng trống. Tối đa ${HOME_LIMITS.storyBody} ký tự.`,
      validation: (Rule) => Rule.max(HOME_LIMITS.storyBody).error(`Tối đa ${HOME_LIMITS.storyBody} ký tự.`),
    }),
    defineField({
      name: 'image',
      title: 'Ảnh chính',
      type: 'imageWithAlt',
      description: 'Có thể thêm sau khi có ảnh.',
    }),
    defineField({
      name: 'detailImage',
      title: 'Ảnh chi tiết',
      type: 'imageWithAlt',
      description: 'Không bắt buộc. Một ảnh cận cảnh nhỏ đặt cạnh ảnh chính.',
    }),
    defineField({
      // Inactive legacy field: the Our Story CTA is deferred until /our-story
      // exists. Hidden and read-only; the stored value (`_type: 'cta'`) is kept
      // as is and never rendered by new code. It is declared as a plain object
      // with a weak reference and no rules (not the shared `cta`), so neither
      // our rules nor Sanity's built-in checks (e.g. "Referenced document must
      // be published", URL format) can block publishing.
      name: 'cta',
      title: 'Nút hành động (tạm ẩn)',
      type: 'object',
      hidden: true,
      readOnly: true,
      fields: [
        defineField({ name: 'label', title: 'Nhãn nút', type: 'string' }),
        defineField({
          name: 'link',
          title: 'Đích đến',
          type: 'object',
          fields: [
            defineField({ name: 'linkType', title: 'Loại đích đến', type: 'string' }),
            defineField({
              name: 'internalLink',
              title: 'Trang trong website',
              type: 'reference',
              to: INTERNAL_LINK_TYPES.map((type) => ({ type })),
              weak: true,
            }),
            defineField({ name: 'page', title: 'Trang cố định', type: 'string' }),
            defineField({ name: 'href', title: 'Địa chỉ liên kết ngoài', type: 'string' }),
          ],
        }),
      ],
    }),
  ],
  preview: {
    select: {
      title: 'headline',
      media: 'image.asset.asset',
    },
  },
})
