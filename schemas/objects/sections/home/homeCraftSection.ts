import { defineType, defineField } from 'sanity'
import { HOME_LIMITS } from '../../../../lib/home/sections'
import { incompleteStageWarning, validateStageCount } from '../../../../sanity/homeValidation'

// Homepage craft process (v0 "craft process"). Optional: the section shows once
// it has a title and 2–8 named stages (lib/home/sections.ts). No CTA: its only
// design destination (Our Story) is deferred. No bilingual fields before the
// localization decision.
export default defineType({
  name: 'homeCraftSection',
  title: 'Quy trình làm gốm',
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
      name: 'stages',
      title: 'Các công đoạn',
      type: 'array',
      description: `Từ ${HOME_LIMITS.minStages} đến ${HOME_LIMITS.maxStages} công đoạn, theo thứ tự làm gốm. Mỗi công đoạn cần có tên; nội dung và ảnh có thể thêm sau.`,
      of: [
        {
          type: 'object',
          name: 'homeCraftStage',
          title: 'Công đoạn',
          fields: [
            defineField({
              name: 'title',
              title: 'Tên công đoạn',
              type: 'string',
              description: `Tối đa ${HOME_LIMITS.stageTitle} ký tự.`,
              validation: (Rule) => Rule.max(HOME_LIMITS.stageTitle).error(`Tối đa ${HOME_LIMITS.stageTitle} ký tự.`),
            }),
            defineField({
              name: 'body',
              title: 'Mô tả',
              type: 'text',
              rows: 3,
              description: `Không bắt buộc. Tối đa ${HOME_LIMITS.stageBody} ký tự.`,
              validation: (Rule) => Rule.max(HOME_LIMITS.stageBody).error(`Tối đa ${HOME_LIMITS.stageBody} ký tự.`),
            }),
            defineField({
              name: 'image',
              title: 'Ảnh',
              type: 'imageWithAlt',
              description: 'Không bắt buộc. Có thể thêm sau khi có ảnh.',
            }),
          ],
          validation: (Rule) => Rule.custom(incompleteStageWarning).warning(),
          preview: {
            select: { title: 'title', subtitle: 'body', media: 'image.asset.asset' },
            prepare: ({ title, subtitle, media }) => ({ title: title || 'Công đoạn chưa có tên', subtitle, media }),
          },
        },
      ],
      validation: (Rule) => Rule.custom(validateStageCount),
    }),
  ],
  preview: {
    select: { title: 'title' },
    prepare: ({ title }) => ({ title: title || 'Quy trình làm gốm' }),
  },
})
