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
import { SINGLETON_IDS, type SingletonType } from '../lib/sanity/singletons'

function singleton(S: StructureBuilder, type: SingletonType, title: string) {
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
      singleton(S, 'homePage', 'Trang chủ'),
      singleton(S, 'contactPage', 'Cửa hàng & Liên hệ'),
      S.divider(),
      singleton(S, 'navigation', 'Điều hướng'),
      singleton(S, 'siteSettings', 'Cài đặt trang web'),
      S.divider(),
      S.listItem()
        .id('in-development')
        .title('Đang phát triển')
        .child(
          S.list()
            .id('in-development')
            .title('Đang phát triển')
            .items([
              singleton(S, 'aboutPage', 'Câu chuyện của chúng tôi'),
              singleton(S, 'collectionsPage', 'Trang Bộ sưu tập'),
              S.divider(),
              S.documentTypeListItem('collection').title('Bộ sưu tập'),
              S.documentTypeListItem('product').title('Sản phẩm'),
            ]),
        ),
    ])
