// Homepage schema: editorial order, Vietnamese labels, required hero only,
// optional sections that warn instead of blocking, hidden legacy fields, no
// store data, and the shared objects' other consumers. Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { schemaTypes } from '../schemas'
import homePage from '../schemas/documents/homePage'
import { STORE_KIND_TITLES } from '../schemas/documents/store'
import { sectionState } from '../lib/home/sections'
import { ctaState } from '../lib/links/cta'

type Field = {
  name: string
  type: string
  title?: string
  description?: string
  group?: string
  hidden?: unknown
  readOnly?: unknown
  validation?: unknown
  fields?: Field[]
  of?: Field[]
  weak?: boolean
}
type TypeDef = { name: string; title?: string; fields?: Field[]; validation?: unknown }

const types = new Map((schemaTypes as unknown as TypeDef[]).map((t) => [t.name, t]))
const typeDef = (name: string) => types.get(name)!
const fieldOf = (typeName: string, name: string) => typeDef(typeName).fields!.find((f) => f.name === name)!

/** Records the rule calls a validation function makes, e.g. ['required', 'max', 'custom', 'warning']. */
function ruleCalls(validation: unknown): { name: string; args: unknown[] }[][] {
  if (typeof validation !== 'function') return []
  const chains: { name: string; args: unknown[] }[][] = []
  const rule = () => {
    const calls: { name: string; args: unknown[] }[] = []
    chains.push(calls)
    const proxy: unknown = new Proxy({}, { get: (_t, name) => (...args: unknown[]) => (calls.push({ name: String(name), args }), proxy) })
    return proxy
  }
  const root = new Proxy({}, { get: (_t, name) => (...args: unknown[]) => (rule() as Record<string, (...a: unknown[]) => unknown>)[String(name)](...args) })
  validation(root)
  return chains
}
const callNames = (validation: unknown) => ruleCalls(validation).flat().map((c) => c.name)
const customs = (validation: unknown) =>
  ruleCalls(validation).filter((chain) => chain.some((c) => c.name === 'custom')).map((chain) => ({
    fn: chain.find((c) => c.name === 'custom')?.args[0] as ((v: unknown, c?: unknown) => unknown) | undefined,
    level: chain.some((c) => c.name === 'warning') ? 'warning' : 'error',
  }))

test('Homepage fields follow the page order, with Vietnamese titles and groups', () => {
  const fields = (homePage as unknown as TypeDef).fields!
  assert.deepEqual(fields.map((f) => f.name), ['hero', 'aboutTeaser', 'craftProcess', 'brandStatement', 'storesSection', 'seo', 'featuredCollections', 'featuredProducts'])
  assert.deepEqual(
    (homePage as unknown as { groups: { name: string; title: string }[] }).groups.map((g) => g.title),
    ['Phần mở đầu', 'Câu chuyện', 'Quy trình làm gốm', 'Thông điệp', 'Cửa hàng', 'SEO'],
  )
  for (const f of fields.filter((f) => !f.hidden)) {
    assert.ok(f.title && !/^(Hero|Story|Featured|About|Process)/.test(f.title), `${f.name} has a Vietnamese title`)
    assert.ok(f.group, `${f.name} is in a group`)
  }
  assert.equal(homePage.title, 'Trang chủ')
})

test('only the hero is required; optional sections only warn', () => {
  const fields = (homePage as unknown as TypeDef).fields!
  assert.ok(callNames(fields.find((f) => f.name === 'hero')!.validation).includes('required'))
  for (const name of ['aboutTeaser', 'craftProcess', 'brandStatement', 'storesSection']) {
    const field = fields.find((f) => f.name === name)!
    assert.ok(!callNames(field.validation).includes('required'), `${name} is optional`)
    assert.deepEqual(customs(field.validation).map((c) => c.level), ['warning'], `${name} reports missing content as a warning`)
  }
})

test('nested fields of optional sections carry no required rules (an unfinished stage cannot block publishing)', () => {
  const walk = (fields: Field[], path: string) => {
    for (const f of fields) {
      const here = `${path}.${f.name}`
      assert.ok(!callNames(f.validation).includes('required'), `${here} has no required rule`)
      const errors = customs(f.validation).filter((c) => c.level === 'error')
      // The only error-level custom rules allowed are length limits and the stage maximum.
      if (errors.length) assert.equal(here, 'homeCraftSection.stages', `${here} has no blocking custom rule`)
      if (f.fields) walk(f.fields, here)
      for (const item of f.of ?? []) {
        if (item.fields) walk(item.fields, `${here}[]`)
        assert.deepEqual(customs(item.validation).map((c) => c.level).filter((l) => l === 'error'), [], `${here}[] item rule is a warning`)
      }
    }
  }
  for (const name of ['teaserSection', 'homeCraftSection', 'homeBrandStatement', 'homeStoresSection']) walk(typeDef(name).fields!, name)
})

test('section warnings and the stage maximum come from the shared section states', () => {
  const warn = customs(fieldOf('homePage', 'craftProcess').validation)[0].fn!
  const stage = (title: string) => ({ _key: title, title })
  assert.equal(warn(undefined), true)
  assert.equal(warn({ title: 'Quy trình', stages: [stage('A'), stage('B')] }), true)
  assert.match(String(warn({ title: 'Quy trình', stages: [stage('A')] })), /ít nhất 2 công đoạn/)
  assert.match(String(warn({ title: 'Quy trình', stages: [stage('A'), stage('B'), { _key: 'c', body: 'Nung' }] })), /tên của mỗi công đoạn/)
  const stagesField = typeDef('homeCraftSection').fields!.find((f) => f.name === 'stages')!
  const max = customs(stagesField.validation)[0].fn!
  assert.equal(max(Array.from({ length: 8 }, (_, i) => stage(String(i)))), true)
  assert.match(String(max(Array.from({ length: 9 }, (_, i) => stage(String(i))))), /Tối đa 8/)
  assert.equal(max([...Array.from({ length: 8 }, (_, i) => stage(String(i))), { _key: 'empty' }]), true, 'empty stages are not counted')
  const stageWarn = customs(stagesField.of![0].validation)[0].fn!
  assert.match(String(stageWarn({ _key: 'x', body: 'Nung' })), /chưa có tên/)
  assert.equal(stageWarn({ _key: 'x' }), true)
  assert.equal(stageWarn({ _key: 'x', title: 'Nung' }), true)
})

test('legacy fields are hidden, read-only and cannot block publishing', () => {
  for (const name of ['featuredCollections', 'featuredProducts']) {
    const field = fieldOf('homePage', name)
    assert.equal(field.hidden, true)
    assert.equal(field.readOnly, true)
    assert.equal(field.validation, undefined)
    const section = typeDef(field.type)
    for (const f of section.fields!) {
      assert.equal(f.validation, undefined, `${field.type}.${f.name} has no rules`)
      for (const item of f.of ?? []) assert.equal(item.weak, true, `${field.type}.${f.name} references are weak (no built-in reference check)`)
    }
  }
  // The story CTA is a plain object with no rules and a weak reference, so not
  // even Sanity's built-in reference or URL checks apply to it.
  const storyCta = fieldOf('teaserSection', 'cta')
  assert.equal(storyCta.hidden, true)
  assert.equal(storyCta.readOnly, true)
  assert.equal(storyCta.type, 'object', 'not the shared cta type')
  const walk = (fields: Field[] | undefined): Field[] => (fields ?? []).flatMap((f) => [f, ...walk(f.fields)])
  for (const f of walk(storyCta.fields)) {
    assert.equal(f.validation, undefined, `story cta ${f.name} has no rules`)
    assert.notEqual(f.type, 'url', 'no built-in URL check')
    if (f.type === 'reference') assert.equal(f.weak, true)
  }
  assert.deepEqual(walk(storyCta.fields).map((f) => f.name), ['label', 'link', 'linkType', 'internalLink', 'page', 'href'], 'every stored key is declared')
})

test('legacy strong references are preserved: nothing in the schema or our code rewrites them', () => {
  // Weak-reference configuration changes how *new* references are written, not
  // stored ones. Sanity converts a stored reference only when an editor clicks
  // the reference input's strength-mismatch button (sanity 5.12), and these
  // inputs are never rendered (hidden). Nothing else may write to them: no
  // initial values, no editable input, no rules.
  const legacyFields = [fieldOf('homePage', 'featuredCollections'), fieldOf('homePage', 'featuredProducts'), fieldOf('teaserSection', 'cta')]
  const walk = (fields: Field[] | undefined): Field[] => (fields ?? []).flatMap((f) => [f, ...walk(f.fields), ...walk(f.of)])
  for (const field of legacyFields) {
    assert.equal(field.hidden, true, `${field.name} input is never rendered`)
    assert.equal(field.readOnly, true, `${field.name} cannot be edited`)
    const nested = walk(field.fields ?? typeDef(field.type).fields)
    for (const f of [field, ...nested]) assert.equal((f as { initialValue?: unknown }).initialValue, undefined, `${f.name} has no initial value`)
  }

  // A document holding strong (legacy) references, deep-frozen: any write by a
  // helper or validator would throw.
  const strong = (ref: string) => ({ _type: 'reference', _ref: ref, _key: ref })
  const freeze = <T,>(value: T): T => {
    if (value && typeof value === 'object') for (const v of Object.values(value)) freeze(v)
    return Object.freeze(value)
  }
  const document = freeze({
    _id: 'drafts.homePage',
    _type: 'homePage',
    hero: { _type: 'hero', headline: 'Gốm', cta: { _type: 'cta', label: 'Xem', link: { _type: 'link', linkType: 'internal', internalLink: { _type: 'reference', _ref: 'contactPage' } } } },
    aboutTeaser: { _type: 'teaserSection', headline: 'Câu chuyện', cta: { _type: 'cta', label: 'Câu chuyện', link: { _type: 'link', linkType: 'internal', internalLink: { _type: 'reference', _ref: 'aboutPage' } } } },
    featuredCollections: { _type: 'featuredCollectionsSection', headline: 'BST', collections: [strong('collection-1')] },
    featuredProducts: { _type: 'featuredProductsSection', headline: 'SP', products: [strong('product-1')] },
  })
  const snapshot = JSON.stringify(document)

  // Every Homepage rule, at every depth, run against the frozen document.
  const run = (fields: Field[], value: Record<string, unknown> | undefined, path: (string | { _key: string })[]) => {
    for (const f of fields) {
      const v = value?.[f.name]
      for (const { fn } of customs(f.validation)) assert.doesNotThrow(() => fn?.(v, { document, path: [...path, f.name], parent: value }))
      const nested = f.fields ?? (types.get(f.type)?.fields as Field[] | undefined)
      if (nested && v && typeof v === 'object' && !Array.isArray(v)) run(nested, v as Record<string, unknown>, [...path, f.name])
    }
  }
  run((homePage as unknown as TypeDef).fields!, document as unknown as Record<string, unknown>, [])
  for (const kind of ['hero', 'story'] as const) sectionState(kind, kind === 'hero' ? document.hero : document.aboutTeaser)
  assert.equal(ctaState(document.hero.cta), 'complete', 'a strong reference is a complete raw destination')
  assert.equal(JSON.stringify(document), snapshot, 'values are unchanged')
  assert.ok(!('_weak' in document.featuredCollections.collections[0]), 'strong references stay strong')

  // The site never reads the legacy references (PR 5: the Homepage query does
  // not project them) and never filters any reference on its strength.
  const queries = readFileSync(join(__dirname, '../lib/sanity/queries.ts'), 'utf8')
  const homeQuery = queries.slice(queries.indexOf('export const HOME_PAGE_QUERY'), queries.indexOf('export const getHomePage'))
  assert.ok(homeQuery.length > 0)
  assert.doesNotMatch(homeQuery, /featuredCollections|featuredProducts|collections\[\]->|products\[\]->/)
  assert.doesNotMatch(queries, /_weak|_strengthenOnPublish/)
})

test('the Homepage holds no store data and no new store queries', () => {
  const names: string[] = []
  const collect = (fields: Field[] | undefined) => {
    for (const f of fields ?? []) {
      names.push(f.name)
      collect(f.fields ?? typeDef(f.type)?.fields)
      for (const item of f.of ?? []) collect(item.fields)
    }
  }
  collect(typeDef('homeStoresSection').fields)
  for (const forbidden of ['address', 'openingHours', 'hours', 'phone', 'email', 'notices', 'stores', 'kind', 'directionsUrl', 'boutiqueLabel', 'studioLabel', 'contactLinkLabel']) {
    assert.ok(!names.includes(forbidden), `homeStoresSection has no ${forbidden}`)
  }
  for (const file of ['schemas/documents/homePage.ts', 'schemas/objects/sections/home/homeStoresSection.ts']) {
    assert.doesNotMatch(readFileSync(join(__dirname, '..', file), 'utf8'), /_type\s*==\s*["']store["']/)
  }
  assert.ok(STORE_KIND_TITLES.boutique, 'store kinds stay defined by the Store model')
})

test('craft stages have no bilingual fields before the localization decision', () => {
  const stage = typeDef('homeCraftSection').fields!.find((f) => f.name === 'stages')!.of![0]
  assert.deepEqual(stage.fields!.map((f) => f.name), ['title', 'body', 'image'])
})

test('shared objects: Vietnamese labels, hotspot kept, eyebrow only on the Homepage', () => {
  for (const name of ['cta', 'link', 'imageWithAlt', 'seo', 'hero']) {
    // Vietnamese: diacritics, or one of the plain-ASCII Vietnamese titles.
    for (const f of typeDef(name).fields!) {
      assert.ok(f.title && (/[à-ỹđ]/i.test(f.title) || ['SEO', 'Trang trong website'].includes(f.title)), `${name}.${f.name}: "${f.title}"`)
    }
  }
  const asset = fieldOf('imageWithAlt', 'asset') as Field & { options?: { hotspot?: boolean } }
  assert.equal(asset.options?.hotspot, true)
  const eyebrow = fieldOf('hero', 'eyebrow')
  const hidden = eyebrow.hidden as (ctx: { document?: { _type: string } }) => boolean
  assert.equal(hidden({ document: { _type: 'homePage' } }), false)
  assert.equal(hidden({ document: { _type: 'aboutPage' } }), true, 'hidden on Our Story (aboutPage)')
})

test('shared object consumers keep their requirements', () => {
  // Navigation: a link and label are still required.
  assert.ok(callNames(fieldOf('navItem', 'label').validation).includes('required'))
  assert.ok(callNames(fieldOf('navItem', 'link').validation).includes('required'))
  // About still requires its hero; the hero still requires a headline and an image.
  assert.ok(callNames(fieldOf('aboutPage', 'hero').validation).includes('required'))
  assert.ok(callNames(fieldOf('hero', 'headline').validation).includes('required'))
  const image = customs(fieldOf('hero', 'image').validation)[0]
  assert.equal(image.level, 'error')
  assert.notEqual(image.fn!({ _type: 'imageWithAlt' }), true, 'an empty hero image blocks publishing')
  // Collections index: its empty-state CTA stays optional.
  assert.equal(fieldOf('collectionsPage', 'emptyCta').validation, undefined)
  // Merchandise schemas are untouched.
  assert.ok(callNames(fieldOf('collection', 'coverImage').validation).includes('required'))
  assert.deepEqual(callNames(fieldOf('product', 'images').validation), ['required', 'min', 'max'])
})
