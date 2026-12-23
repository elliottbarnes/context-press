import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
const root = new URL('../docs/', import.meta.url)
const read = path => readFile(new URL(path, root), 'utf8')

test('Pages publishes only the five expected regular files, without subdirectories or links', async () => {
  const files = await readdir(root, { withFileTypes: true })
  assert.deepEqual(files.map(f => f.name).sort(), ['app.js','index.html','mark.svg','press.js','site.css'])
  assert.ok(files.every(f => f.isFile()))
})

test('only same-origin assets load, no referrers or runtime network, and portfolio navigation remains intact', async () => {
  const html = await read('index.html')
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1].split('; ')
  for (const directive of ["default-src 'none'", "script-src 'self'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(directive))
  assert.match(html, /name="referrer" content="no-referrer"/)
  assert.match(html, /href="https:\/\/elliottbarnes.ca\/#context-press"/)
  assert.match(html, /href="https:\/\/github.com\/elliottbarnes\/context-press"/)
  assert.match(html, /rel="canonical" href="https:\/\/elliottbarnes.github.io\/context-press\/"/)
  for (const file of ['app.js','press.js']) {
    const code = await read(file)
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|\bfetch\s*\(|\beval\s*\(/)
  }
})
