import { defineType, defineField } from 'sanity'

// Inactive legacy section: hidden on the Homepage until merchandise returns.
// Stored values are kept; no validation rules, so they can never block
// publishing (sanity/validationPaths.ts → INACTIVE_LEGACY_FIELDS).
export default defineType({
  name: 'featuredCollectionsSection',
  title: 'Featured Collections Section',
  type: 'object',
  fields: [
    defineField({
      name: 'headline',
      title: 'Section Headline',
      type: 'string',
    }),
    defineField({
      name: 'collections',
      title: 'Collections',
      type: 'array',
      // weak: Sanity's built-in reference check is skipped, so a stored reference
      // to an unpublished document cannot block publishing either.
      of: [{ type: 'reference', to: [{ type: 'collection' }], weak: true }],
      description: '1–3 collections. The grid layout is designed for this range.',
    }),
  ],
})
