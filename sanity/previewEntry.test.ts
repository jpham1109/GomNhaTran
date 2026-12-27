// Studio draft preview entry: which documents get the action, how the secret
// is sent (form body, never a URL, into a new tab without opener) and the
// two-click flow. The action runs in
// the Studio; its browser behaviour is checked in the acceptance steps
// (docs/project/hosting.md). Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  PREVIEW_COPY,
  PREVIEW_ENABLE_PATH,
  PREVIEW_TYPES,
  addPreviewAction,
  isPreviewType,
  prepareSecret,
  submitPreviewForm,
} from './previewEntry'

test('the preview action is added to Homepage and Store documents only, after the guards', () => {
  assert.deepEqual([...PREVIEW_TYPES], ['homePage', 'store'])
  assert.deepEqual(addPreviewAction(['publish'], 'homePage', 'preview'), ['publish', 'preview'])
  assert.deepEqual(addPreviewAction(['publish'], 'store', 'preview'), ['publish', 'preview'])
  for (const type of ['contactPage', 'aboutPage', 'siteSettings', 'navigation', 'collectionsPage', 'product', 'collection']) {
    assert.equal(isPreviewType(type), false, type)
    assert.deepEqual(addPreviewAction(['publish'], type, 'preview'), ['publish'], type)
  }
})

function fakeDocument({ failSubmit = false } = {}) {
  const events: string[] = []
  const form = {
    method: '', action: '', target: '', rel: '', style: { display: '' }, children: [] as { name: string; value: string; type: string }[],
    setAttribute(name: string, value: string) { if (name === 'rel') this.rel = value },
    appendChild(child: { name: string; value: string; type: string }) { this.children.push(child) },
    submit() {
      events.push('submit')
      if (failSubmit) throw new Error('submission refused')
    },
    remove() { events.push('remove') },
  }
  const input = { type: '', name: '', value: '' }
  const doc = {
    createElement: (tag: string) => (tag === 'form' ? form : input),
    body: { appendChild: () => events.push('append') },
  }
  return { doc: doc as never, form, events }
}

test('the secret is POSTed in a hidden form field to the enable route, never in a URL', () => {
  const { doc, form, events } = fakeDocument()
  assert.equal(submitPreviewForm(doc, 'the-secret'), true)
  assert.equal(form.method, 'POST')
  assert.equal(form.action, PREVIEW_ENABLE_PATH)
  assert.equal(PREVIEW_ENABLE_PATH, '/api/draft-mode/enable')
  assert.doesNotMatch(form.action, /\?|secret/)
  // noopener only applies to a newly created tab (a named, pre-opened window
  // keeps its opener, as checked in Chrome), so the target is always a new tab.
  assert.equal(form.target, '_blank')
  assert.equal(form.rel, 'noopener', 'the new tab gets no reference to the Studio')
  assert.deepEqual(form.children, [{ type: 'hidden', name: 'secret', value: 'the-secret' }])
  assert.deepEqual(events, ['append', 'submit', 'remove'])
})

test('a refused submission reports failure and still removes the form holding the secret', () => {
  const { doc, events } = fakeDocument({ failSubmit: true })
  assert.equal(submitPreviewForm(doc, 'the-secret'), false)
  assert.deepEqual(events, ['append', 'submit', 'remove'])
  const broken = { createElement: () => { throw new Error('no DOM') }, body: { appendChild: () => {} } }
  assert.equal(submitPreviewForm(broken as never, 'the-secret'), false)
})

test('the first click prepares a secret; any failure is reported, never thrown', async () => {
  assert.deepEqual(await prepareSecret(async () => 'the-secret'), { kind: 'ready', secret: 'the-secret' })
  assert.deepEqual(await prepareSecret(async () => { throw new Error('403 Forbidden') }), { kind: 'failed' })
  assert.deepEqual(await prepareSecret(() => { throw new Error('sync') }), { kind: 'failed' })
  assert.deepEqual(await prepareSecret(async () => ''), { kind: 'failed' })
})

test('the action: no pre-opened window; the secret is submitted only from the dialog\'s fresh click', () => {
  const source = readFileSync(join(__dirname, 'previewAction.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(source, /window\.open|PREVIEW_WINDOW_NAME|\.opener|\.document\./, 'no window is opened or touched')
  const handle = source.slice(source.indexOf('const onHandle'), source.indexOf('const close'))
  assert.match(handle, /prepareSecret\(/)
  assert.doesNotMatch(handle, /submitPreviewForm/, 'the first click never submits')
  assert.match(handle, /\.finally\(\(\) => setBusy\(false\)\)/, 'busy always resets (prepareSecret never rejects)')
  const confirm = source.slice(source.indexOf('onConfirm'))
  assert.match(confirm, /^onConfirm: \(\) => \{\s*(\/\/.*\s*)?setDialog\(submitPreviewForm\(document, dialog\.secret\) \? null : \{ kind: 'failed' \}\)/, 'submitted synchronously in the confirm click')
  assert.equal((source.match(/submitPreviewForm\(/g) ?? []).length, 1)
  assert.doesNotMatch(source, /sanity-preview-secret|[?&]secret=|location\.href|console\./)
  assert.doesNotMatch(source, /presentationTool|toggle-preview-access-sharing|vercel-protection-bypass/)
})

test('the Studio wiring composes the guards with the preview action; no Presentation tool', () => {
  const config = readFileSync(join(__dirname, '../sanity.config.ts'), 'utf8')
  assert.match(config, /actions: withPreviewAction\(documentActions\),/)
  assert.doesNotMatch(config, /presentationTool|sanity\/presentation/)
})

test('Studio wording is Vietnamese and states what is previewed', () => {
  assert.equal(PREVIEW_COPY.label, 'Xem trước trên trang web')
  assert.match(PREVIEW_COPY.title, /Trang chủ và Cửa hàng/)
  assert.match(PREVIEW_COPY.title, /một giờ/)
  assert.match(PREVIEW_COPY.ready, /thẻ mới/)
  assert.equal(PREVIEW_COPY.open, 'Mở bản xem trước')
})
