/**
 * Studio validation for the Homepage sections (schemas/documents/homePage.ts),
 * built on the shared section states (lib/home/sections.ts).
 *
 * Optional sections report missing content as a **warning** (the section is
 * simply not shown), never an error, so the owner can fill them in gradually
 * without blocking the Hero. Rule violations (too long, uploaded image
 * without alt text, partial CTA, too many stages) are errors, reported on
 * the fields themselves; nested fields carry no "required" rules.
 */

import { HOME_LIMITS, SECTION_PARTS, isStageStarted, sectionState, type SectionKind } from '../lib/home/sections'

export function incompleteSectionWarning(kind: SectionKind) {
  return (section: unknown): true | string => {
    const state = sectionState(kind, section)
    if (state.status !== 'incomplete') return true
    const parts = state.missing.map((key) => SECTION_PARTS[key] ?? key)
    return `Mục này chưa đủ thông tin nên sẽ chưa hiển thị trên trang chủ. Còn thiếu: ${parts.join(', ')}.`
  }
}

/** craftProcess.stages: the maximum is a hard limit; the minimum is part of the section warning. */
export function validateStageCount(stages: unknown): true | string {
  const started = Array.isArray(stages) ? stages.filter(isStageStarted).length : 0
  return started > HOME_LIMITS.maxStages ? `Tối đa ${HOME_LIMITS.maxStages} công đoạn.` : true
}

/** Warning on an individual stage that has content but no title (it is not counted). */
export function incompleteStageWarning(stage: unknown): true | string {
  const title = typeof stage === 'object' && stage !== null ? (stage as { title?: unknown }).title : undefined
  const hasTitle = typeof title === 'string' && title.trim().length > 0
  return isStageStarted(stage) && !hasTitle ? 'Công đoạn này chưa có tên nên chưa được tính.' : true
}
