import { defineType, defineField } from 'sanity'
import { SINGLETON_TITLES } from '../../lib/sanity/singletons'
import { validatePhone } from '../../sanity/storeValidation'

export default defineType({
  name: 'siteSettings',
  title: 'Site Settings',
  type: 'document',
  fields: [
    defineField({
      name: 'siteTitle',
      title: 'Site Title',
      type: 'string',
      validation: Rule => Rule.required().max(60),
      description: 'Used in browser tabs and as the SEO fallback title.',
    }),
    defineField({
      name: 'logo',
      title: 'Logo',
      type: 'imageWithAlt',
      description: 'Alt text should be your studio name, e.g. "Gom Nha Tran".',
    }),
    defineField({
      name: 'defaultSeo',
      title: 'Default SEO',
      type: 'seo',
      description: 'Fallback used when a page has no SEO fields set.',
    }),
    defineField({
      name: 'businessContact',
      title: 'Thông tin liên hệ công khai',
      description:
        'Email và số điện thoại công khai của cơ sở, dùng chung cho mọi trang. Mạng xã hội nằm trong mục "Social Links".',
      type: 'object',
      fields: [
        defineField({
          name: 'publicEmail',
          title: 'Email liên hệ công khai',
          description:
            'Hiển thị trên website. Đây KHÔNG phải địa chỉ nhận tin nhắn từ biểu mẫu liên hệ (địa chỉ đó được cấu hình riêng, không lưu trong Sanity).',
          type: 'string',
          validation: (Rule) => Rule.email(),
        }),
        defineField({
          name: 'phone',
          title: 'Số điện thoại công khai',
          type: 'string',
          validation: (Rule) => Rule.custom(validatePhone),
        }),
      ],
    }),
    defineField({
      name: 'socialLinks',
      title: 'Social Links',
      type: 'object',
      fields: [
        defineField({ name: 'instagram', title: 'Instagram', type: 'url' }),
        defineField({ name: 'facebook', title: 'Facebook', type: 'url' }),
        defineField({
          name: 'zalo',
          title: 'Zalo',
          description: 'Liên kết Zalo công khai của cơ sở (https://zalo.me/…).',
          type: 'url',
          validation: (Rule) => Rule.uri({ scheme: ['https'] }),
        }),
        defineField({ name: 'pinterest', title: 'Pinterest', type: 'url' }),
      ],
    }),
    defineField({
      name: 'footerTagline',
      title: 'Footer Tagline',
      type: 'string',
      validation: Rule => Rule.max(120),
    }),
  ],
  // Fixed Vietnamese title (lib/sanity/singletons.ts), never derived from content.
  preview: {
    prepare: () => ({ title: SINGLETON_TITLES.siteSettings }),
  },
})
