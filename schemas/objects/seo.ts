import { defineType, defineField } from 'sanity'

export default defineType({
  name: 'seo',
  title: 'SEO',
  type: 'object',
  description: 'Không bắt buộc. Để trống thì website dùng thông tin mặc định trong Cài đặt website.',
  fields: [
    defineField({
      name: 'metaTitle',
      title: 'Tiêu đề trên công cụ tìm kiếm',
      type: 'string',
      validation: (Rule) => Rule.max(60).error('Tối đa 60 ký tự.'),
      description: 'Hiện trên tab trình duyệt và kết quả tìm kiếm. Tối đa 60 ký tự.',
    }),
    defineField({
      name: 'metaDescription',
      title: 'Mô tả trên công cụ tìm kiếm',
      type: 'text',
      rows: 2,
      validation: (Rule) => Rule.max(155).error('Tối đa 155 ký tự.'),
      description: 'Đoạn mô tả ngắn hiện dưới tiêu đề trong kết quả tìm kiếm. Tối đa 155 ký tự.',
    }),
    defineField({
      name: 'ogImage',
      title: 'Ảnh khi chia sẻ lên mạng xã hội',
      type: 'imageWithAlt',
      description: 'Không bắt buộc. Kích thước khuyến nghị 1200×630 px.',
    }),
  ],
})
