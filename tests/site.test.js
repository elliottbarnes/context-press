import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
const root = new URL('../docs/', import.meta.url)
const read = path => readFile(new URL(path, root), 'utf8')

test('static sources contain only the seven expected regular files, without subdirectories or links', async () => {
  const files = await readdir(root, { withFileTypes: true })
  assert.deepEqual(files.map(f => f.name).sort(), ['app.js','index.html','lab.js','mark.svg','press.js','samples.js','site.css'])
  assert.ok(files.every(f => f.isFile()))
})

test('same-origin assets and lab only, no referrers or network calls in the private builder', async () => {
  const html = await read('index.html')
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1].split('; ')
  for (const directive of ["default-src 'none'", "script-src 'self'", "connect-src 'self'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(directive))
  assert.match(html, /name="referrer" content="no-referrer"/)
  assert.match(html, /href="https:\/\/elliottbarnes.ca\/#context-press"/)
  assert.match(html, /href="https:\/\/github.com\/elliottbarnes\/context-press"/)
  assert.match(html, /rel="canonical" href="https:\/\/elliottbarnes\.ca\/context-press\/"/)
  for (const file of ['app.js','press.js','samples.js','lab.js']) {
    const code = await read(file)
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|\beval\s*\(/)
    if (file !== 'lab.js') assert.doesNotMatch(code, /\bfetch\s*\(/)
    else {
      assert.deepEqual([...code.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]).sort(), ['compare','lab-status','preset','results'])
      assert.match(code,/credentials: 'omit'/)
      assert.match(code,/redirect: 'error'/)
      assert.match(code,/referrerPolicy: 'no-referrer'/)
      assert.doesNotMatch(code,/\.\/app\.js|querySelector|location\.(search|hash)|\bbody:/)
    }
  }
})
