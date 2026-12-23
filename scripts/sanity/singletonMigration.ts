/**
 * Plans the copy of legacy random-ID singleton documents to their canonical
 * IDs (lib/sanity/singletons.ts). Pure: takes a raw-perspective snapshot of the
 * dataset and returns what would be written; the runner
 * (migrate-singleton-ids.ts) fetches the snapshot and commits the plan.
 *
 * Guarantees:
 *  - Copy only. The plan contains `create` operations for canonical IDs and
 *    nothing else: legacy documents are never patched, unpublished or deleted,
 *    and references are never rewritten.
 *  - Published and draft states are copied independently, each to its own
 *    canonical ID (`<type>` and `drafts.<type>`), with every user-authored
 *    field, reference and array `_key` unchanged.
 *  - Idempotent: a state already copied with identical content is skipped.
 *  - Conflict-aware: several legacy sources, a source or canonical ID holding
 *    another document type, a canonical ID with different content, release
 *    versions, or a published copy with a reference that would not resolve,
 *    all block the whole run.
 *  - Types with no source document are left for the Studio to initialise.
 *  - The fingerprint binds the reviewed plan to its project and dataset, the
 *    planned operations and copy contents, and every document state and
 *    reference finding the plan depends on. Any change invalidates it.
 *
 * Concurrency: destination collisions are prevented at write time (`create`
 * fails if a target ID exists). Source changes are not locked: the runner
 * rechecks the plan immediately before committing and verifies source
 * revisions afterwards, and an editorial freeze covers the remaining window.
 */

import { createHash } from 'node:crypto'
import { SINGLETON_TYPES, type SingletonType } from '../../lib/sanity/singletons'

export type RawDoc = {
  _id: string
  _type: string
  _rev: string
  [key: string]: unknown
}

/** The Sanity project and dataset a plan was computed for. */
export type MigrationEnv = { projectId: string; dataset: string }

type DocState = 'published' | 'draft'

export type CopyAction = {
  type: SingletonType
  state: DocState
  sourceId: string
  sourceRev: string
  targetId: string
  /** The document to create: the source with its ID replaced and system fields dropped. */
  document: RawDoc
  contentHash: string
  fields: string[]
}

export type TypePlan =
  | { type: SingletonType; status: 'no-source' }
  | { type: SingletonType; status: 'canonical' }
  | { type: SingletonType; status: 'migrate'; legacyId: string; actions: CopyAction[]; alreadyCopied: DocState[] }
  | { type: SingletonType; status: 'conflict'; reasons: string[] }

export type ReferenceFinding = { fromId: string; path: string; ref: string }

export type MigrationPlan = {
  env: MigrationEnv
  types: TypePlan[]
  actions: CopyAction[]
  /** References from other documents to a legacy ID; reassign before deleting the legacy document. */
  incomingReferences: ReferenceFinding[]
  /** References inside planned copies that point at a legacy ID; reassign before legacy deletion. */
  copyReferencesToLegacy: ReferenceFinding[]
  /** References in a draft copy whose target doesn't exist (allowed, but reported). */
  draftDanglingReferences: ReferenceFinding[]
  /** Anything listed here stops the run. */
  blocking: string[]
  fingerprint: string
}

// System fields the Content Lake sets itself; everything else is copied as is.
const SYSTEM_FIELDS = new Set(['_id', '_rev', '_createdAt', '_updatedAt'])

const draftId = (id: string) => `drafts.${id}`
const isVersionId = (id: string) => id.startsWith('versions.')

export function baseId(id: string) {
  if (id.startsWith('drafts.')) return id.slice('drafts.'.length)
  if (isVersionId(id)) return id.split('.').slice(2).join('.')
  return id
}

/** Document content without system fields: what an editor authored. */
export function content(doc: RawDoc): Record<string, unknown> {
  return Object.fromEntries(Object.entries(doc).filter(([key]) => !SYSTEM_FIELDS.has(key)))
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

export function contentHash(doc: RawDoc) {
  return sha256(stableStringify(content(doc)))
}

/** Every `_ref` in a value, with a JSON path that uses array `_key`s where present. */
export function findReferences(value: unknown, path = ''): { path: string; ref: string; weak: boolean }[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => {
      const key =
        item && typeof item === 'object' && typeof (item as { _key?: unknown })._key === 'string'
          ? `[_key=="${(item as { _key: string })._key}"]`
          : `[${i}]`
      return findReferences(item, `${path}${key}`)
    })
  }
  if (!value || typeof value !== 'object') return []
  const obj = value as Record<string, unknown>
  const own = typeof obj._ref === 'string' ? [{ path: path || '(root)', ref: obj._ref, weak: obj._weak === true }] : []
  return own.concat(
    Object.entries(obj)
      .filter(([key]) => key !== '_ref')
      .flatMap(([key, v]) => findReferences(v, path ? `${path}.${key}` : key)),
  )
}

const byFinding = (a: ReferenceFinding, b: ReferenceFinding) =>
  stableStringify(a) < stableStringify(b) ? -1 : stableStringify(a) > stableStringify(b) ? 1 : 0

function planType(type: SingletonType, docs: RawDoc[], byId: Map<string, RawDoc>, blocking: string[]): TypePlan {
  const canonical = { published: byId.get(type), draft: byId.get(draftId(type)) }
  const reasons: string[] = []

  for (const doc of [canonical.published, canonical.draft]) {
    if (doc && doc._type !== type) reasons.push(`canonical ID ${doc._id} is used by a "${doc._type}" document`)
  }
  const ofType = docs.filter((d) => d._type === type)
  const versions = ofType.filter((d) => isVersionId(d._id))
  if (versions.length) reasons.push(`release versions exist (${versions.map((d) => d._id).join(', ')}); resolve the release first`)

  const legacyIds = [...new Set(ofType.filter((d) => !isVersionId(d._id)).map((d) => baseId(d._id)))]
    .filter((id) => id !== type)
    .sort()
  if (legacyIds.length > 1) reasons.push(`ambiguous: ${legacyIds.length} legacy source documents (${legacyIds.join(', ')})`)

  if (reasons.length) {
    blocking.push(...reasons.map((r) => `${type}: ${r}`))
    return { type, status: 'conflict', reasons }
  }
  if (legacyIds.length === 0) {
    return canonical.published || canonical.draft ? { type, status: 'canonical' } : { type, status: 'no-source' }
  }

  const legacyId = legacyIds[0]
  const actions: CopyAction[] = []
  const alreadyCopied: DocState[] = []
  const states: [DocState, RawDoc | undefined, RawDoc | undefined, string][] = [
    ['published', byId.get(legacyId), canonical.published, type],
    ['draft', byId.get(draftId(legacyId)), canonical.draft, draftId(type)],
  ]

  // The published and draft sources share a base ID but are separate
  // documents; each must independently be of the singleton's type.
  for (const [state, source] of states) {
    if (source && source._type !== type) {
      reasons.push(`legacy ${state} ${source._id} is a "${source._type}" document, not "${type}"`)
    }
  }

  for (const [state, source, target, targetId] of states) {
    if (reasons.length) break
    if (!source) {
      if (target) reasons.push(`canonical ${state} ${targetId} exists but the legacy document has no ${state} version`)
      continue
    }
    if (target) {
      if (contentHash(target) === contentHash(source)) alreadyCopied.push(state)
      else reasons.push(`canonical ${state} ${targetId} exists with different content from ${source._id}`)
      continue
    }
    const document = { ...content(source), _id: targetId } as RawDoc
    actions.push({
      type,
      state,
      sourceId: source._id,
      sourceRev: source._rev,
      targetId,
      document,
      contentHash: contentHash(source),
      fields: Object.keys(source).filter((key) => !key.startsWith('_')),
    })
  }

  if (reasons.length) {
    blocking.push(...reasons.map((r) => `${type}: ${r}`))
    return { type, status: 'conflict', reasons }
  }
  return { type, status: 'migrate', legacyId, actions, alreadyCopied }
}

export function planSingletonMigration(docs: RawDoc[], env: MigrationEnv): MigrationPlan {
  const byId = new Map(docs.map((d) => [d._id, d]))
  const blocking: string[] = []
  const types = SINGLETON_TYPES.map((type) => planType(type, docs, byId, blocking))
  const actions = types.flatMap((t) => (t.status === 'migrate' ? t.actions : []))
  const legacyIds = new Set(types.flatMap((t) => (t.status === 'migrate' ? [t.legacyId] : [])))

  // References from other documents to a legacy ID. Copying doesn't change
  // them, but they must be reassigned before the legacy document is deleted
  // (a strong reference blocks deletion).
  const incomingReferences: ReferenceFinding[] = []
  for (const doc of docs) {
    if (legacyIds.has(baseId(doc._id))) continue
    for (const r of findReferences(content(doc))) {
      if (legacyIds.has(r.ref)) incomingReferences.push({ fromId: doc._id, path: r.path, ref: r.ref })
    }
  }
  incomingReferences.sort(byFinding)

  // References carried into a canonical copy that still point at a legacy ID
  // (e.g. a legacy navigation draft linking to the legacy contact page). The
  // copy preserves them as is; they are reassigned before legacy deletion.
  const copyReferencesToLegacy: ReferenceFinding[] = []
  // A published copy with a strong reference to a missing document would be
  // rejected by the Content Lake; block it up front. Drafts may hold such
  // references, so they are only reported.
  const draftDanglingReferences: ReferenceFinding[] = []
  for (const action of actions) {
    for (const r of findReferences(action.document)) {
      const finding = { fromId: action.targetId, path: r.path, ref: r.ref }
      if (legacyIds.has(r.ref)) copyReferencesToLegacy.push(finding)
      if (byId.has(r.ref)) continue
      if (action.state === 'draft') draftDanglingReferences.push(finding)
      else if (!r.weak) blocking.push(`${action.type}: published copy references missing document ${r.ref} at ${r.path}`)
    }
  }
  copyReferencesToLegacy.sort(byFinding)
  draftDanglingReferences.sort(byFinding)

  // Every document the plan depends on, with its revision: singleton-typed
  // documents, anything at a canonical or legacy base ID, and documents
  // referencing a legacy ID.
  const documents = docs
    .filter(
      (d) =>
        (SINGLETON_TYPES as readonly string[]).includes(d._type) ||
        (SINGLETON_TYPES as readonly string[]).includes(baseId(d._id)) ||
        legacyIds.has(baseId(d._id)) ||
        incomingReferences.some((r) => r.fromId === d._id),
    )
    .map((d) => `${d._id}@${d._rev}@${d._type}`)
    .sort()

  const fingerprint = sha256(
    stableStringify({
      version: 2,
      env: { projectId: env.projectId, dataset: env.dataset },
      documents,
      types: types.map((t) => ({
        type: t.type,
        status: t.status,
        ...(t.status === 'migrate' ? { legacyId: t.legacyId, alreadyCopied: t.alreadyCopied } : {}),
      })),
      actions: actions.map((a) => ({
        type: a.type,
        state: a.state,
        operation: 'create',
        sourceId: a.sourceId,
        sourceRev: a.sourceRev,
        targetId: a.targetId,
        contentHash: a.contentHash,
      })),
      incomingReferences,
      copyReferencesToLegacy,
      draftDanglingReferences,
      blocking,
    }),
  ).slice(0, 16)

  return {
    env,
    types,
    actions,
    incomingReferences,
    copyReferencesToLegacy,
    draftDanglingReferences,
    blocking,
    fingerprint,
  }
}

/**
 * Why an --apply run must stop before writing, or null if it may proceed.
 * `reviewed` is the fingerprint from the approved dry run; `current` and
 * `recheck` are plans computed at apply time, the second immediately before
 * the transaction is committed.
 */
export function applyBlocker(
  reviewed: string | undefined,
  current: MigrationPlan,
  recheck: MigrationPlan,
  { freezeConfirmed }: { freezeConfirmed: boolean },
): string | null {
  if (current.blocking.length || recheck.blocking.length) return 'blocking issues are present'
  if (!freezeConfirmed) return 'the editorial freeze was not confirmed (--freeze-confirmed)'
  if (!reviewed) return 'no --plan fingerprint was given'
  if (reviewed !== current.fingerprint) {
    return `--plan ${reviewed} does not match the current plan ${current.fingerprint}; the dataset, project or plan changed since the reviewed dry run`
  }
  if (recheck.fingerprint !== current.fingerprint) return 'the dataset changed while preparing the write'
  if (!recheck.actions.length) return 'nothing to copy'
  return null
}

/**
 * Post-write verification. `applied` is the plan that was committed; `after`
 * is a fresh raw snapshot. Returns every failure found (empty when verified):
 * each copy exists with the planned type and content, each source still has
 * the reviewed revision and content (no concurrent edit), and a rerun of the
 * planner finds nothing left to copy and nothing blocking.
 */
export function verifyMigration(applied: MigrationPlan, after: RawDoc[]): string[] {
  const byId = new Map(after.map((d) => [d._id, d]))
  const failures: string[] = []

  for (const action of applied.actions) {
    const copy = byId.get(action.targetId)
    if (!copy) failures.push(`${action.targetId}: copy is missing`)
    else {
      if (copy._type !== action.type) failures.push(`${action.targetId}: copy has type "${copy._type}", expected "${action.type}"`)
      if (contentHash(copy) !== action.contentHash) failures.push(`${action.targetId}: copy content differs from the reviewed source`)
    }

    const source = byId.get(action.sourceId)
    if (!source) failures.push(`${action.sourceId}: source is missing`)
    else {
      if (source._rev !== action.sourceRev) {
        failures.push(`${action.sourceId}: source revision changed during the migration (${action.sourceRev} → ${source._rev})`)
      }
      if (contentHash(source) !== action.contentHash) failures.push(`${action.sourceId}: source content changed during the migration`)
    }
  }

  const rerun = planSingletonMigration(after, applied.env)
  if (rerun.actions.length) failures.push(`rerun plan still has ${rerun.actions.length} create(s)`)
  for (const b of rerun.blocking) failures.push(`rerun plan is blocked: ${b}`)
  return failures
}
