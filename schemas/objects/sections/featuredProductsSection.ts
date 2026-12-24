import { defineType, defineField } from 'sanity'

// Inactive legacy section: hidden on the Homepage until merchandise returns.
// Stored values are kept; no validation rules, so they can never block
// publishing (sanity/validationPaths.ts → INACTIVE_LEGACY_FIELDS).
export default defineType({
  name: 'featuredProductsSection',
  title: 'Featured Products Section',
  type: 'object',
  fields: [
    defineField({
      name: 'headline',
      title: 'Section Headline',
      type: 'string',
    }),
    defineField({
      name: 'products',
      title: 'Products',
      type: 'array',
      // weak: Sanity's built-in reference check is skipped, so a stored reference
      // to an unpublished document cannot block publishing either.
      of: [{ type: 'reference', to: [{ type: 'product' }], weak: true }],
      description: '1–4 products. The grid is designed for this number.',
    }),
  ],
})
