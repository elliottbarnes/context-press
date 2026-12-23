import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect, readBatch, build, rank, bytes, MAX } from '../docs/press.js'

const example = (name, text) => new File([text], name)

test('denied names, unsupported formats and oversized files are skipped before reading', async () => {
  let reads = 0
  const files = [
    '.env', 'service-account.json', 'secrets.py', 'package-lock.json',
    'a.min.js', 'dist/main.js', 'node_modules/x/index.js', '.ssh/config.txt',
    'src/../file.js', 'image.png', 'profile\nrole.js', 'src/\u202efile.js', 'large.md'
  ].map(name => ({
    name, size: name === 'large.md' ? MAX.file + 1 : 10,
    arrayBuffer() { reads++ }
  }))
  const {entries} = await readBatch(files)
  assert.equal(reads, 0)
  assert.equal(entries.length, files.length)
  assert.ok(entries.every(item => item.reason && !('text' in item)))
  assert.equal(entries[0].name, 'Withheld name')
})

test('invalid UTF-8, binary content and likely credentials do not reach the packet', async () => {
  const { entries } = await readBatch([
    example('invalid.txt', new Uint8Array([0xc3, 0x28])),
    example('binary.txt', 'hello\x00world'),
    example('notes.txt', 'Api-Key = [redacted]'),
    example('settings.json', '{"password":"[redacted]"}'),
    example('debug.js', '-----BEGIN ' + 'PRIVATE KEY-----'),
    example('file.md','Authorization: [redacted]'),
    example('guide.md', 'Read the docs.')
  ])
  assert.equal(entries.filter(e => e.reason).length, 6)
  assert.ok(entries.slice(0, 6).every(e => !('text' in e)))
  const result = build(entries, '', 4000, new Set(entries.keys()))
  assert.equal(result.selected.size, 1)
  assert.ok(result.text.includes('Read the docs.'))
  assert.ok(!result.text.includes('redacted'))
})

test('duplicates match complete contents across imports and retain source byte accounting', async () => {
  const first = await readBatch([example('one.py', 'café')])
  const second = await readBatch([example('two.py', 'café'), example('three.py', 'café\n')], first.entries)
  const all = [...first.entries, ...second.entries]
  assert.deepEqual([all[1].duplicate, all[1].text], [true, undefined])
  const result = build(all, 'Check output', 1000)
  assert.equal(result.source, 16)
  assert.deepEqual([...result.selected], [0, 2])
  assert.ok(!result.text.includes('two.py'))
})

test('ranking prefers name matches then body matches and shorter files', () => {
  const files = [inspect('main.js', 'test'), inspect('second.js', 'ferry'), inspect('ferry.js', 'mock service'), inspect('a.js', 'x')]
  assert.deepEqual(rank(files, 'Check the ferry').map(e => e.index), [2,1,3,0])
})

test('an oversized top match never crowds out a fitting smaller file', () => {
  const entries = [inspect('schedule.js', 'x'.repeat(500)), inspect('sail.js', 'a\r\nb')]
  const result = build(entries, 'schedule', 64)
  assert.deepEqual([...result.selected], [1])
  assert.ok(result.text.includes('a\r\nb'))
  assert.equal(result.size, Buffer.byteLength(result.text))
  assert.ok(result.size <= 64 * 4)
  const manual = build(entries, 'schedule', 64, new Set([0]))
  assert.match(manual.warning, /Over budget/)
  assert.ok(manual.text.includes('x'.repeat(500)))
})

test('question, labels, file fences and Unicode all count towards the budget', () => {
  const entries = [inspect('hôte.md', '☃'.repeat(75) + '\n```\ncode\n```\n')]
  const task = 'Check this 🔍'
  const baseline = build(entries, task, 500)
  const limit = Math.ceil(Buffer.byteLength(baseline.text) / 4)
  assert.equal(baseline.tokens, limit)
  assert.equal(bytes('☃'), 3)
  assert.match(baseline.text, /\n````\n☃/)
  assert.equal(build(entries, task, limit).text, baseline.text)
  assert.equal(build(entries, task, limit - 1).text, '')
})

test('invalid budgets and unsafe questions keep the packet empty', () => {
  const files = [inspect('board.js', 'export const port = 0')]
  for (const budget of [NaN, Infinity, -1, 0, 63, 64.5, 1000001]) {
    const packet = build(files, '', budget, new Set([0]))
    assert.equal(packet.text, '')
    assert.ok(packet.warning)
  }
  for (const task of ['passWord: placeholder', '\u202e', 'x'.repeat(MAX.question + 1)]) {
    const packet = build(files, task, 300)
    assert.equal(packet.text, '')
    assert.ok(packet.warning)
  }
})

test('batch limits are visible, and files outside those limits remain unread', async () => {
  let reads = 0
  const stub = {name: 'okay.js',size: 5,arrayBuffer() { reads++ }}
  const result = await readBatch([stub,stub], Array(MAX.entries - 1).fill({size: MAX.file, reason:'duplicate'}))
  assert.equal(result.overflow, 1)
  assert.match(result.entries[0].reason, /3 MiB/)
  assert.equal(reads, 0)
})

test('many budgets preserve whole content, stable ordering and an exact byte total', () => {
  const files = Array.from({ length: 35 }, (_, n) => inspect('file-' + n + '.txt', ('a'.repeat(n + 1) + '★' + n + '\r\n').repeat(n + 1)))
  for (let budget = 64; budget <= 1500; budget += 17) {
    const packet = build(files, 'Sample', budget)
    assert.ok(Buffer.byteLength(packet.text) <= budget * 4)
    assert.equal(packet.size, Buffer.byteLength(packet.text))
    for (const index of packet.selected) assert.ok(packet.text.includes(files[index].text))
    assert.equal(build(files, 'Sample', budget, packet.selected).text, packet.text)
  }
})

test('sensitive path components and names of suspected credential files are withheld', async () => {
  const files = [
    example('private-account-123.json', 'redacted'),
    example('service-account.json', 'redacted'),
    example('team.txt', 'Api-key = [redacted]'),
    {name: 'safe.txt', webkitRelativePath:'protected/.hidden/team.txt',size:10}
  ]
  const { entries } = await readBatch(files)
  assert.ok(entries.every(e => e.name === 'Withheld name' && !e.text))
  assert.equal(inspect('secrets.yaml', 'value').name, 'Withheld name')
})

test('reset while a read is pending discards the batch and skips every subsequent file', async () => {
  for (const fail of [true, false]) {
    let stopped = false
    let nextReads = 0
    const { promise, resolve, reject } = Promise.withResolvers()
    const pending = { name:'pending.js', size: 1, arrayBuffer: () => promise }
    const next = { name:'next.js', size: 1, arrayBuffer: () => { nextReads++ } }
    const reading = readBatch([pending, next], [], () => stopped)
    stopped = true
    if (fail) reject(new Error('read interrupted'))
    else resolve(new TextEncoder().encode('x'))
    assert.deepEqual(await reading, { entries: [], overflow: 0, cancelled: true })
    assert.equal(nextReads, 0)
    assert.equal((await readBatch([next], [], () => true)).cancelled, true)
    assert.equal(nextReads, 0)
  }
})
