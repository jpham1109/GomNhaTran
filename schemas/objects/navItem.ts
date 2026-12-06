import { defineType, defineField } from 'sanity'
import { SITE_PAGES } from '../../lib/links/sitePages'

export default defineType({
  name: 'navItem',
  title: 'Navigation Item',
  type: 'object',
  fields: [
    defineField({
      name: 'label',
      title: 'Label',
      type: 'string',
      validation: Rule => Rule.required().max(30),
      description: 'Text shown in the nav bar.',
    }),
    defineField({
      name: 'link',
      title: 'Destination',
      type: 'link',
      validation: Rule => Rule.required(),
    }),
  ],
  preview: {
    select: {
      title: 'label',
      linkType: 'link.linkType',
      subtitle: 'link.href',
      internalRef: 'link.internalLink._ref',
      page: 'link.page',
    },
    prepare({ title, linkType, subtitle, internalRef, page }) {
      if (linkType === 'page') {
        const sitePage = page && Object.hasOwn(SITE_PAGES, page) ? SITE_PAGES[page as keyof typeof SITE_PAGES] : null
        return { title, subtitle: sitePage ? `→ ${sitePage.title}` : 'No link set' }
      }
      return {
        title,
        subtitle: subtitle ?? (internalRef ? '→ Internal page' : 'No link set'),
      }
    },
  },
})
