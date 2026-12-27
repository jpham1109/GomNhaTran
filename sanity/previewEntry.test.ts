// Studio draft preview entry: which documents get the action, how the secret
// is sent (form body, never a URL) and the popup fallback. The action runs in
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
  PREVIEW_WINDOW_NAME,
  addPreviewAction,
  isPreviewType,
  isUsablePreviewWindow,
  startPreview,
  submitPreviewForm,
  type PreviewWindow,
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
  assert.equal(submitPreviewForm(doc, 'the-secret', 'gnt-draft-preview'), true)
  assert.equal(form.method, 'POST')
  assert.equal(form.action, PREVIEW_ENABLE_PATH)
  assert.equal(PREVIEW_ENABLE_PATH, '/api/draft-mode/enable')
  assert.doesNotMatch(form.action, /\?|secret/)
  assert.equal(form.target, 'gnt-draft-preview')
  assert.equal(form.rel, 'noopener', 'a new tab gets no reference to the Studio')
  assert.deepEqual(form.children, [{ type: 'hidden', name: 'secret', value: 'the-secret' }])
  assert.deepEqual(events, ['append', 'submit', 'remove'])
})

test('a refused submission reports failure and still removes the form holding the secret', () => {
  const { doc, events } = fakeDocument({ failSubmit: true })
  assert.equal(submitPreviewForm(doc, 'the-secret', '_blank'), false)
  assert.deepEqual(events, ['append', 'submit', 'remove'])
  const broken = { createElement: () => { throw new Error('no DOM') }, body: { appendChild: () => {} } }
  assert.equal(submitPreviewForm(broken as never, 'the-secret', '_blank'), false)
})

/** A window as the Studio sees it; `crossOrigin` makes reading its location throw. */
function fakeWindow({ href = 'about:blank', closed = false, crossOrigin = false } = {}) {
  const calls: string[] = []
  const win = {
    get closed() { return closed },
    close() { calls.push('close') },
    get location() {
      if (crossOrigin) throw new DOMException('Blocked a frame from accessing a cross-origin frame.', 'SecurityError')
      return { href }
    },
  }
  return { win: win as PreviewWindow, calls }
}

function run(openWindow: () => PreviewWindow | null, opts: { secret?: () => Promise<string>; submitOk?: boolean } = {}) {
  const order: string[] = []
  const submits: [string, string][] = []
  const pending = startPreview({
    openWindow: () => {
      order.push('open')
      return openWindow()
    },
    createSecret: () => {
      order.push('secret')
      return (opts.secret ?? (async () => 'the-secret'))()
    },
    submit: (secret, target) => {
      submits.push([secret, target])
      return opts.submitOk ?? true
    },
  })
  return { pending, order, submits }
}

test('the window is opened synchronously, before the secret is created, and the form submitted into it', async () => {
  const { win, calls } = fakeWindow()
  const { pending, order, submits } = run(() => win)
  assert.deepEqual(order, ['open', 'secret'], 'both before startPreview returns')
  assert.deepEqual(await pending, { kind: 'opened' })
  assert.deepEqual(submits, [['the-secret', PREVIEW_WINDOW_NAME]])
  assert.deepEqual(calls, [])
  // An earlier preview window on this site is reused.
  const reused = fakeWindow({ href: 'https://site.example/' })
  assert.deepEqual(await run(() => reused.win).pending, { kind: 'opened' })
})

test('a reused window now on another site is left alone; the fresh-click fallback is offered', async () => {
  const { win, calls } = fakeWindow({ crossOrigin: true })
  assert.equal(isUsablePreviewWindow(win), false)
  const { pending, submits } = run(() => win)
  assert.deepEqual(await pending, { kind: 'blocked', secret: 'the-secret' })
  assert.deepEqual(submits, [], 'nothing submitted into an unknown page')
  assert.deepEqual(calls, [], 'not closed either')
})

test('a blocked popup, a closed window or a browser exception falls back to the fresh-click dialog', async () => {
  assert.deepEqual(await run(() => null).pending, { kind: 'blocked', secret: 'the-secret' })
  assert.deepEqual(await run(() => fakeWindow({ closed: true }).win).pending, { kind: 'blocked', secret: 'the-secret' })
  const throwing = run(() => {
    throw new DOMException('denied', 'SecurityError')
  })
  assert.deepEqual(throwing.order, ['open', 'secret'], 'the secret is still created')
  assert.deepEqual(await throwing.pending, { kind: 'blocked', secret: 'the-secret' })
})

test('a failed submission into the window falls back and closes the blank window', async () => {
  const { win, calls } = fakeWindow()
  assert.deepEqual(await run(() => win, { submitOk: false }).pending, { kind: 'blocked', secret: 'the-secret' })
  assert.deepEqual(calls, ['close'])
})

test('a secret that cannot be created, asynchronously or synchronously, is a failure that never throws', async () => {
  const rejected = fakeWindow()
  const a = run(() => rejected.win, { secret: async () => { throw new Error('403 Forbidden') } })
  assert.deepEqual(await a.pending, { kind: 'failed' })
  assert.deepEqual(rejected.calls, ['close'], 'the blank window is closed')

  const thrown = fakeWindow({ href: 'https://site.example/' })
  const b = run(() => thrown.win, { secret: () => { throw new Error('sync') } })
  assert.deepEqual(await b.pending, { kind: 'failed' })
  assert.deepEqual(thrown.calls, [], 'an earlier preview window is kept')
  assert.deepEqual(b.submits, [])
})

test('the action opens its window before the asynchronous secret, and has a popup fallback', () => {
  const source = readFileSync(join(__dirname, 'previewAction.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const open = source.indexOf("window.open('', PREVIEW_WINDOW_NAME)")
  const create = source.indexOf('createPreviewSecret(client')
  assert.ok(open >= 0 && create > open, 'window opened synchronously in the click handler')
  assert.match(source, /startPreview\(\{/)
  assert.match(source, /\.finally\(\(\) => setBusy\(false\)\)/, 'busy always resets (startPreview never rejects)')
  assert.match(source, /submitPreviewForm\(document, dialog\.secret, '_blank'\)/, 'fallback from a fresh click')
  assert.doesNotMatch(source, /sanity-preview-secret|[?&]secret=|location\.href|console\.|\.document\.|\.opener/, 'no access to the opened window')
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
