import { defineType, defineField } from 'sanity'
import { IMAGE_LIMITS } from '../../lib/home/sections'
import { validateImageAlt, validateImageAsset } from '../../sanity/imageValidation'
import type { ValidationContextLike } from '../../sanity/validationPaths'

// Alt text is required whenever an image is uploaded. On the Homepage an image
// slot left without an upload counts as empty and never blocks publishing;
// elsewhere the previous rules apply (sanity/imageValidation.ts).
export default defineType({
  name: 'imageWithAlt',
  title: 'Ảnh',
  type: 'object',
  fields: [
    defineField({
      name: 'asset',
      title: 'Ảnh',
      type: 'image',
      description: 'Có thể đặt điểm trọng tâm (hotspot) để ảnh được cắt đúng chỗ trên mọi màn hình.',
      options: { hotspot: true },
      validation: (Rule) => Rule.custom((value, context) => validateImageAsset(value, context as ValidationContextLike)),
    }),
    defineField({
      name: 'alt',
      title: 'Mô tả ảnh',
      type: 'string',
      description: 'Bắt buộc khi có ảnh. Mô tả ngắn gọn nội dung ảnh cho người dùng trình đọc màn hình và công cụ tìm kiếm. Tối đa 125 ký tự.',
      validation: (Rule) => Rule.custom((value, context) => validateImageAlt(value, context as ValidationContextLike)),
    }),
    defineField({
      name: 'caption',
      title: 'Chú thích',
      type: 'string',
      description: 'Không bắt buộc. Chỉ hiển thị ở những nơi trình bày ảnh kèm chú thích.',
      validation: (Rule) => Rule.max(IMAGE_LIMITS.caption).error(`Chú thích tối đa ${IMAGE_LIMITS.caption} ký tự.`),
    }),
  ],
  // Internal preview (array item cards in Studio).
  // When a PARENT document selects this field for its own preview media, go deeper:
  //   named field:  'coverImage.asset.asset'
  //   array item:   'images.0.asset.asset'
  // The outer .asset is this object's image field.
  // The inner .asset is the Sanity binary asset reference inside that image type.
  preview: {
    select: { title: 'alt', media: 'asset' },
  },
})
