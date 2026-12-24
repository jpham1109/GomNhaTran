import { defineType, defineField } from 'sanity'
import { SINGLETON_TITLES } from '../../lib/sanity/singletons'

export default defineType({
  name: 'contactPage',
  title: 'Contact Page',
  type: 'document',
  groups: [
    { name: 'info', title: 'Contact Info' },
    { name: 'locations', title: 'Locations' },
    { name: 'form', title: 'Inquiry Form' },
    { name: 'seo', title: 'SEO' },
  ],
  fields: [
    defineField({
      name: 'headline',
      title: 'Headline',
      type: 'string',
      group: 'info',
      validation: Rule => Rule.required().max(60),
    }),
    defineField({
      name: 'subheadline',
      title: 'Subheadline',
      type: 'string',
      group: 'info',
      validation: Rule => Rule.max(120),
    }),
    defineField({
      name: 'email',
      title: 'Contact Email',
      type: 'string',
      group: 'info',
      validation: Rule => Rule.required().email(),
      description:
        'Public email displayed on the page. It is not meant to be the inquiry form recipient: form delivery moves to a server-side setting with PR 8 (until then the unfinished form still reads this field). Public contact details are moving to Cài đặt trang web → Thông tin liên hệ công khai.',
    }),
    defineField({
      name: 'phone',
      title: 'Phone Number',
      type: 'string',
      group: 'info',
      validation: Rule => Rule.required().max(20),
    }),
    defineField({
      name: 'instagramUrl',
      title: 'Instagram URL',
      type: 'url',
      group: 'info',
      description: 'Full URL, e.g. https://instagram.com/gomnhatran',
    }),
    defineField({
      name: 'facebookUrl',
      title: 'Facebook URL',
      type: 'url',
      group: 'info',
      description: 'Full URL, e.g. https://facebook.com/gomnhatran',
    }),
    defineField({
      name: 'locations',
      title: 'Locations',
      type: 'array',
      group: 'locations',
      validation: Rule => Rule.min(1),
      of: [
        {
          type: 'object',
          name: 'location',
          fields: [
            defineField({
              name: 'label',
              title: 'Label',
              type: 'string',
              validation: Rule => Rule.required().max(60),
              description: 'e.g. "Old Quarter – Hàng Bông" or "Bát Tràng Studio"',
            }),
            defineField({
              name: 'address',
              title: 'Address',
              type: 'text',
              rows: 3,
              validation: Rule => Rule.required(),
            }),
          ],
          preview: {
            select: { title: 'label', subtitle: 'address' },
          },
        },
      ],
    }),
    defineField({
      name: 'formEnabled',
      title: 'Show Inquiry Form',
      type: 'boolean',
      group: 'form',
      initialValue: true,
    }),
    defineField({
      name: 'seo',
      title: 'SEO',
      type: 'seo',
      group: 'seo',
    }),
  ],
  // Fixed Vietnamese title (lib/sanity/singletons.ts), never derived from content.
  preview: {
    prepare: () => ({ title: SINGLETON_TITLES.contactPage }),
  },
})
