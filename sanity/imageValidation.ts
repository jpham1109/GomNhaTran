/**
 * Studio validation for the shared `imageWithAlt` object.
 *
 * Image state works on both shapes (lib/home/sections.ts → imageState):
 * a raw `{ asset: { asset: { _ref } }, alt }` or a projected `{ url, alt }`.
 *
 * - Where an image has been uploaded, alt text is always required.
 * - On documents with optional image slots (OPTIONAL_IMAGE_DOCUMENT_TYPES), an
 *   image object without an upload is treated as absent: it never blocks
 *   publishing. Required images say so on their own field (requireImage).
 * - Everywhere else (products, collections, stores, settings…) the previous
 *   behaviour is unchanged: an image object needs an upload and alt text.
 */

import { IMAGE_LIMITS, hasImageAsset } from '../lib/home/sections'
import type { ValidationContextLike } from './validationPaths'

export const IMAGE_ALT_MAX = IMAGE_LIMITS.alt

export const OPTIONAL_IMAGE_DOCUMENT_TYPES: ReadonlySet<string> = new Set(['homePage'])

export const IMAGE_MESSAGES = {
  missingAsset: 'Tải ảnh lên.',
  missingAlt: 'Nhập mô tả ảnh (cho người dùng trình đọc màn hình và công cụ tìm kiếm).',
  altTooLong: `Mô tả ảnh tối đa ${IMAGE_ALT_MAX} ký tự.`,
  requiredImage: 'Cần có ảnh trước khi xuất bản (bản nháp vẫn lưu được khi chưa có ảnh).',
} as const

const optionalSlots = (context: ValidationContextLike) =>
  typeof context.document?._type === 'string' && OPTIONAL_IMAGE_DOCUMENT_TYPES.has(context.document._type)

/** imageWithAlt.asset */
export function validateImageAsset(asset: unknown, context: ValidationContextLike): true | string {
  if (optionalSlots(context)) return true
  return hasImageAsset({ asset }) ? true : IMAGE_MESSAGES.missingAsset
}

/** imageWithAlt.alt */
export function validateImageAlt(alt: unknown, context: ValidationContextLike): true | string {
  const text = typeof alt === 'string' ? alt.trim() : ''
  if (text.length > IMAGE_ALT_MAX) return IMAGE_MESSAGES.altTooLong
  const uploaded = hasImageAsset(context.parent)
  if (text || (!uploaded && optionalSlots(context))) return true
  return IMAGE_MESSAGES.missingAlt
}

/** For a field whose image is required to publish (e.g. hero.image). */
export function requireImage(image: unknown): true | string {
  return hasImageAsset(image) ? true : IMAGE_MESSAGES.requiredImage
}
