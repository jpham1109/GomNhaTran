/**
 * Studio navigation for a nontechnical owner (labels in Vietnamese).
 *
 * Launch content comes first; everything not yet on the live site sits under
 * "Đang phát triển" (in development). Nothing is hidden from the data, only
 * from the top level of the Studio.
 *
 * Singletons open their canonical document ID directly. When that document
 * doesn't exist yet the form opens empty, and the first edit creates the draft
 * at the canonical ID (this is how missing singletons are initialised).
 */

import type { StructureBuilder, StructureResolver } from 'sanity/structure'
import { SINGLETON_IDS, SINGLETON_TITLES, type SingletonType } from '../lib/sanity/singletons'

const STORE_ORDERING = [
  { field: 'displayOrder', direction: 'asc' as const },
  { field: 'name', direction: 'asc' as const },
]

function singleton(S: StructureBuilder, type: SingletonType) {
  const title = SINGLETON_TITLES[type]
  return S.listItem()
    .id(type)
    .title(title)
    .schemaType(type)
    .child(S.document().schemaType(type).documentId(SINGLETON_IDS[type]).title(title))
}

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Nội dung')
    .items([
      singleton(S, 'homePage'),
      S.listItem()
        .id('stores-and-contact')
        .title('Cửa hàng & Liên hệ')
        .child(
          S.list()
            .id('stores-and-contact')
            .title('Cửa hàng & Liên hệ')
            .items([
              singleton(S, 'contactPage'),
              S.divider(),
              S.listItem()
                .id('stores')
                .title('Tất cả địa điểm')
                .schemaType('store')
                .child(S.documentTypeList('store').title('Tất cả địa điểm').defaultOrdering(STORE_ORDERING)),
              S.listItem()
                .id('stores-listed')
                .title('Đủ điều kiện hiển thị trên website')
                .schemaType('store')
                .child(
                  S.documentList()
                    .id('stores-listed')
                    .title('Đủ điều kiện hiển thị trên website')
                    .schemaType('store')
                    // Eligibility only, not actual display: the site shows these only once
                    // LOCATIONS_SOURCE is 'stores' (lib/contact/contentSources.ts), and only
                    // their published versions. Same rules as lib/stores/stores.ts.
                    .filter('_type == "store" && websiteVisible == true && ownerConfirmed == true && defined(slug.current)')
                    .defaultOrdering(STORE_ORDERING),
                ),
            ]),
        ),
      S.divider(),
      singleton(S, 'navigation'),
      singleton(S, 'siteSettings'),
      S.divider(),
      S.listItem()
        .id('in-development')
        .title('Đang phát triển')
        .child(
          S.list()
            .id('in-development')
            .title('Đang phát triển')
            .items([
              singleton(S, 'aboutPage'),
              singleton(S, 'collectionsPage'),
              S.divider(),
              S.documentTypeListItem('collection').title('Bộ sưu tập'),
              S.documentTypeListItem('product').title('Sản phẩm'),
            ]),
        ),
    ])
