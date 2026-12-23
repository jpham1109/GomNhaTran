import { defineType, defineField } from 'sanity'
import { SINGLETON_TITLES } from '../../lib/sanity/singletons'

export default defineType({
  name: 'navigation',
  title: 'Navigation',
  type: 'document',
  fields: [
    defineField({
      name: 'mainNav',
      title: 'Main Navigation',
      type: 'array',
      of: [{ type: 'navItem' }],
      validation: Rule => Rule.required().min(1).max(6),
      description: 'Maximum 6 items. More than this breaks the header layout.',
    }),
  ],
  // Fixed Vietnamese title (lib/sanity/singletons.ts), never derived from content.
  preview: {
    prepare: () => ({ title: SINGLETON_TITLES.navigation }),
  },
})
