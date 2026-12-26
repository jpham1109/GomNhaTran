import { defineType, defineField } from 'sanity'
import { SINGLETON_TITLES } from '../../lib/sanity/singletons'
import { incompleteSectionWarning } from '../../sanity/homeValidation'

/**
 * The Homepage (canonical singleton `homePage`), in the order the page reads
 * (v0 design 2026-12-04).
 *
 * Only the hero is required. Every other section is optional: while it lacks
 * its minimum content the Studio shows a warning and the section is not shown
 * (lib/home/sections.ts); it never blocks publishing.
 *
 * Store details are not entered here: they come from the shared Store
 * documents (getStores()). The featured collection and product sections are
 * hidden until merchandise returns; their stored values are kept.
 *
 * Since the Homepage source cutover (HOMEPAGE_SOURCE in
 * lib/home/homepageSource.ts, PR 5), publishing this document with a complete
 * hero changes the live website; until then the site shows its fallback.
 */
export default defineType({
  name: 'homePage',
  title: 'Trang chủ',
  type: 'document',
  groups: [
    { name: 'hero', title: 'Phần mở đầu', default: true },
    { name: 'story', title: 'Câu chuyện' },
    { name: 'craft', title: 'Quy trình làm gốm' },
    { name: 'statement', title: 'Thông điệp' },
    { name: 'stores', title: 'Cửa hàng' },
    { name: 'seo', title: 'SEO' },
  ],
  fields: [
    defineField({
      name: 'hero',
      title: 'Phần mở đầu',
      type: 'hero',
      group: 'hero',
      description: 'Bắt buộc: tiêu đề chính và ảnh chính. Phần đầu tiên khách nhìn thấy.',
      validation: (Rule) => Rule.required().error('Trang chủ cần có phần mở đầu.'),
    }),
    defineField({
      // Kept as `aboutTeaser` (no migration): the v0 story teaser.
      name: 'aboutTeaser',
      title: 'Giới thiệu câu chuyện',
      type: 'teaserSection',
      group: 'story',
      description: 'Không bắt buộc. Hiển thị khi có tiêu đề, nội dung và ảnh chính.',
      validation: (Rule) => Rule.custom(incompleteSectionWarning('story')).warning(),
    }),
    defineField({
      name: 'craftProcess',
      title: 'Quy trình làm gốm',
      type: 'homeCraftSection',
      group: 'craft',
      description: 'Không bắt buộc. Hiển thị khi có tiêu đề và 2–8 công đoạn có tên.',
      validation: (Rule) => Rule.custom(incompleteSectionWarning('craft')).warning(),
    }),
    defineField({
      name: 'brandStatement',
      title: 'Thông điệp thương hiệu',
      type: 'homeBrandStatement',
      group: 'statement',
      description: 'Không bắt buộc. Hiển thị khi có câu trích dẫn.',
      validation: (Rule) => Rule.custom(incompleteSectionWarning('brandStatement')).warning(),
    }),
    defineField({
      name: 'storesSection',
      title: 'Cửa hàng',
      type: 'homeStoresSection',
      group: 'stores',
      description: 'Không bắt buộc. Hiển thị khi có tiêu đề và ít nhất một cửa hàng đủ điều kiện hiển thị.',
      validation: (Rule) => Rule.custom(incompleteSectionWarning('stores')).warning(),
    }),
    defineField({
      name: 'seo',
      title: 'SEO',
      type: 'seo',
      group: 'seo',
    }),
    // Inactive legacy fields (merchandise is deferred): hidden and read-only,
    // values kept, never validated (sanity/validationPaths.ts).
    defineField({
      name: 'featuredCollections',
      title: 'Bộ sưu tập nổi bật (tạm ẩn)',
      type: 'featuredCollectionsSection',
      hidden: true,
      readOnly: true,
    }),
    defineField({
      name: 'featuredProducts',
      title: 'Sản phẩm nổi bật (tạm ẩn)',
      type: 'featuredProductsSection',
      hidden: true,
      readOnly: true,
    }),
  ],
  // Fixed Vietnamese title (lib/sanity/singletons.ts), never derived from content.
  preview: {
    prepare: () => ({ title: SINGLETON_TITLES.homePage }),
  },
})
