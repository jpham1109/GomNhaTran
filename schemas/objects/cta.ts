import { defineType, defineField } from 'sanity'
import { ctaDestinationWarningInStudio, validateCtaLabel, validateCtaLink } from '../../sanity/ctaValidation'
import type { ValidationContextLike } from '../../sanity/validationPaths'

// A CTA is optional as a whole: leave both the label and the destination
// empty to have no button. A half-filled CTA is an error (sanity/ctaValidation.ts).
export default defineType({
  name: 'cta',
  title: 'Nút hành động',
  type: 'object',
  description: 'Không bắt buộc. Để trống cả nhãn và đích đến nếu không cần nút.',
  fields: [
    defineField({
      name: 'label',
      title: 'Nhãn nút',
      type: 'string',
      description: 'Ngắn gọn, ví dụ "Xem cửa hàng". Tối đa 30 ký tự.',
      validation: (Rule) => Rule.custom((value, context) => validateCtaLabel(value, context as ValidationContextLike)),
    }),
    defineField({
      name: 'link',
      title: 'Đích đến',
      type: 'link',
      validation: (Rule) => Rule.custom((value, context) => validateCtaLink(value, context as ValidationContextLike)),
    }),
  ],
  validation: (Rule) =>
    Rule.custom((value, context) => ctaDestinationWarningInStudio(value, context as never)).warning(),
})
