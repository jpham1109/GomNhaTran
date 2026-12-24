/**
 * Helpers for Studio validators that depend on where a value sits in its
 * document (Sanity passes `context.document` and `context.path`).
 */

export type PathSegment = string | number | { _key: string } | [number | '', number | '']
export type ValidationContextLike = {
  document?: Record<string, unknown> | null
  path?: ReadonlyArray<PathSegment>
  parent?: unknown
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The value at `path` inside `root` (array items by `_key` or index), or undefined. */
export function valueAtPath(root: unknown, path: ReadonlyArray<PathSegment>): unknown {
  let current: unknown = root
  for (const segment of path) {
    if (Array.isArray(current)) {
      if (typeof segment === 'number') current = current[segment]
      else if (isRecord(segment) && typeof segment._key === 'string') {
        current = current.find((item) => isRecord(item) && item._key === segment._key)
      } else return undefined
    } else if (isRecord(current) && typeof segment === 'string') {
      current = current[segment]
    } else return undefined
  }
  return current
}

/** Field names only (array segments dropped), e.g. ['mainNav', 'link', 'internalLink']. */
export function fieldNames(path: ReadonlyArray<PathSegment> | undefined): string[] {
  return (path ?? []).filter((segment): segment is string => typeof segment === 'string')
}

/**
 * Fields kept only to preserve stored values: hidden in the Studio, never
 * rendered by new code, and never validated, so they cannot block publishing.
 * (Their schema types also carry no blocking rules; this covers shared types
 * such as `cta` whose rules apply elsewhere.)
 */
export const INACTIVE_LEGACY_FIELDS: Readonly<Record<string, ReadonlyArray<ReadonlyArray<string>>>> = {
  homePage: [['aboutTeaser', 'cta'], ['featuredCollections'], ['featuredProducts']],
}

export function isInactiveLegacyPath(context: ValidationContextLike): boolean {
  const type = context.document?._type
  if (typeof type !== 'string') return false
  const names = fieldNames(context.path)
  return (INACTIVE_LEGACY_FIELDS[type] ?? []).some((prefix) => prefix.every((name, i) => names[i] === name))
}
