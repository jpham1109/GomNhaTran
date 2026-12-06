import { defineType, defineField } from 'sanity'
import { SITE_PAGES } from '../../lib/links/sitePages'

export default defineType({
  name: 'link',
  title: 'Link',
  type: 'object',
  fields: [
    defineField({
      name: 'linkType',
      title: 'Link Type',
      type: 'string',
      options: {
        list: [
          { title: 'Internal Page', value: 'internal' },
          { title: 'Site Page', value: 'page' },
          { title: 'External URL', value: 'external' },
        ],
        layout: 'radio',
      },
      initialValue: 'internal',
      validation: Rule => Rule.required(),
    }),
    defineField({
      name: 'internalLink',
      title: 'Internal Page',
      type: 'reference',
      to: [
        { type: 'product' },
        { type: 'collection' },
        { type: 'aboutPage' },
        { type: 'contactPage' },
      ],
      hidden: ({ parent }) => parent?.linkType !== 'internal',
      validation: Rule =>
        Rule.custom((value, context) => {
          const linkType = (context.parent as { linkType?: string })?.linkType
          if (linkType === 'internal' && !value) return 'Select an internal page.'
          return true
        }),
    }),
    defineField({
      name: 'page',
      title: 'Site Page',
      type: 'string',
      description: 'A fixed page of the website. Works without any document being published.',
      options: {
        list: Object.entries(SITE_PAGES).map(([value, { title }]) => ({ title, value })),
        layout: 'radio',
      },
      hidden: ({ parent }) => parent?.linkType !== 'page',
      validation: Rule =>
        Rule.custom((value, context) => {
          const linkType = (context.parent as { linkType?: string })?.linkType
          if (linkType === 'page' && !value) return 'Select a site page.'
          return true
        }),
    }),
    defineField({
      name: 'href',
      title: 'External URL',
      type: 'url',
      hidden: ({ parent }) => parent?.linkType !== 'external',
      validation: Rule =>
        Rule.custom((value, context) => {
          const linkType = (context.parent as { linkType?: string })?.linkType
          if (linkType === 'external' && !value) return 'Enter a URL.'
          return true
        }),
    }),
  ],
})
