// Studio draft preview entry: which documents get the action, how the secret
// is sent (form body, never a URL) and the popup fallback. The action runs in
// the Studio; its browser behaviour is checked in the acceptance steps
// (docs/project/hosting.md). Run with: npm test

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PREVIEW_COPY, PREVIEW_ENABLE_PATH, PREVIEW_TYPES, addPreviewAction, isPreviewType, submitPreviewForm } from './previewEntry'

test('the preview action is added to Homepage and Store documents only, after the guards', () => {
  assert.deepEqual([...PREVIEW_TYPES], ['homePage', 'store'])
  assert.deepEqual(addPreviewAction(['publish'], 'homePage', 'preview'), ['publish', 'preview'])
  assert.deepEqual(addPreviewAction(['publish'], 'store', 'preview'), ['publish', 'preview'])
  for (const type of ['contactPage', 'aboutPage', 'siteSettings', 'navigation', 'collectionsPage', 'product', 'collection']) {
    assert.equal(isPreviewType(type), false, type)
    assert.deepEqual(addPreviewAction(['publish'], type, 'preview'), ['publish'], type)
  }
})

test('the secret is POSTed in a hidden form field to the enable route, never in a URL', () => {
  const events: string[] = []
  const form = {
    method: '', action: '', target: '', style: { display: '' }, children: [] as { name: string; value: string; type: string }[],
    appendChild(child: { name: string; value: string; type: string }) { this.children.push(child) },
    submit() { events.push('submit') },
    remove() { events.push('remove') },
  }
  const input = { type: '', name: '', value: '' }
  const doc = {
    createElement: (tag: string) => (tag === 'form' ? form : input),
    body: { appendChild: () => events.push('append') },
  }
  submitPreviewForm(doc as never, 'the-secret', 'gnt-draft-preview')
  assert.equal(form.method, 'POST')
  assert.equal(form.action, PREVIEW_ENABLE_PATH)
  assert.equal(PREVIEW_ENABLE_PATH, '/api/draft-mode/enable')
  assert.doesNotMatch(form.action, /\?|secret/)
  assert.equal(form.target, 'gnt-draft-preview')
  assert.deepEqual(form.children, [{ type: 'hidden', name: 'secret', value: 'the-secret' }])
  assert.deepEqual(events, ['append', 'submit', 'remove'])
})

test('the action opens its window before the asynchronous secret, and has a popup fallback', () => {
  const source = readFileSync(join(__dirname, 'previewAction.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const open = source.indexOf("window.open('', PREVIEW_WINDOW_NAME)")
  const create = source.indexOf('createPreviewSecret(client')
  assert.ok(open >= 0 && create > open, 'window opened synchronously in the click handler')
  assert.match(source, /submitPreviewForm\(document, secret, PREVIEW_WINDOW_NAME\)/)
  assert.match(source, /submitPreviewForm\(document, dialog\.secret, '_blank'\)/, 'fallback from a fresh click')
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
})
