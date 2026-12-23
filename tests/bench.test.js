import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { request } from 'node:http'
import { once } from 'node:events'
import { devServer } from '../server.mjs'
import { buildSite } from '../build.mjs'

const server = devServer()
const dist = new URL('../dist/', import.meta.url)
let endpoint
before(async () => {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  endpoint = 'http://127.0.0.1:' + server.address().port
})
after(() => server.close())

function send(path, method = 'GET', headers = {}, body) {
  return new Promise((resolve, reject) => {
    const req = request(endpoint, { path, method, headers }, res => {
      let data = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { data += chunk })
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }))
    })
    req.on('error', reject)
    req.end(body)
  })
}

const valid = '/api/bench?sample=ferry&budget=300'
test('server exposes a fixed benchmark, returning names and counts only', async () => {
  const res = await send(valid)
  assert.equal(res.status, 200)
  assert.match(res.headers['content-type'], /^application\/json/)
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.equal(res.headers['x-content-type-options'], 'nosniff')
  assert.equal(res.headers['cross-origin-resource-policy'], 'same-origin')
  assert.equal(res.headers['access-control-allow-origin'], undefined)
  assert.equal(res.headers['set-cookie'], undefined)
  assert.deepEqual(JSON.parse(res.data), {
    sample: 'ferry', budget: 300, sourceBytes: 2691, packetBytes: 960, sourceTokensEstimate: 673,
    packetTokensEstimate: 240, files: ['schedule.test.js', 'schedule.js']
  })
})

test('only exact sample requests work, without reflecting input or permitting uploads', async () => {
  const cases = [
    ['/api/bench'], [valid + '&question=unlisted'], [valid + '&name=unlisted'], [valid + '&count=1'],
    [valid + '&budget=300'], [valid + '&sample=ferry'], [valid + '&'], [valid.replace('300','300.0')],
    [valid.replace('ferry','%66erry')], [valid.replace('ferry','unlisted')], [valid.replace('300','99999999')],
    [valid.replace('300','-1')], [valid.replace('300','0300')], [valid.replace('300','1e6')],
    [valid, 'GET', { 'Content-Length': '8' }, 'unlisted'],
    [valid, 'GET', { 'Transfer-Encoding': 'chunked' }, 'unlisted'],
    [valid, 'GET', { 'Content-Type': 'text/plain' }]
  ]
  for (const args of cases) {
    const res = await send(...args)
    assert.equal(res.status, 400, args[0])
    assert.doesNotMatch(res.data, /unlisted|\bfiles\b/)
  }
  for (const method of ['POST','HEAD','PUT','PATCH','DELETE','OPTIONS']) {
    const res = await send(valid, method)
    assert.equal(res.status, 405)
    assert.equal(res.headers.allow, 'GET')
  }
  for (const site of ['cross-site','same-site']) {
    assert.equal((await send(valid, 'GET', { 'Sec-Fetch-Site': site })).status, 403)
  }
})

test('dev server rejects foreign hosts and only serves app files', async () => {
  for (const name of ['/', '/app.js', '/press.js', '/site.css', '/mark.svg', '/samples.js', '/lab.js']) {
    const res = await send(name)
    assert.equal(res.status, 200)
    assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/)
    assert.equal(res.headers['referrer-policy'], 'no-referrer')
  }
  for (const name of ['/.git/config', '/README.md','/package.json','/../server.mjs','/%2e%2e/server.mjs','/api/bench.js','//lab.js']) {
    assert.equal((await send(name)).status, 404)
  }
  assert.equal((await send('/', 'GET', { Host: 'elsewhere.invalid' })).status, 403)
})

test('the release contains only the app and all six byte-identical benchmark responses', async () => {
  await buildSite(dist)
  const paths = await readdir(dist, { recursive: true })
  const expected = ['api','api/bench','index.html','app.js','lab.js','press.js','samples.js','site.css','mark.svg']
  for (const sample of ['ferry','market']) {
    for (const budget of [160,300,500]) {
      const path = 'api/bench/' + sample + '-' + budget + '.json'
      expected.push(path)
      const result = await send('/api/bench?sample=' + sample + '&budget=' + budget)
      assert.equal(result.status, 200)
      assert.equal(result.data, await readFile(new URL(path, dist), 'utf8'))
      const row = JSON.parse(result.data)
      assert.equal(row.sample, sample)
      assert.equal(row.budget, budget)
      assert.ok(row.packetTokensEstimate <= budget)
      assert.equal(row.packetTokensEstimate, Math.ceil(row.packetBytes / 4))
      if (budget === 160) assert.equal(row.files.length, 1)
      if (budget === 300) assert.equal(row.files.length, 2)
    }
  }
  assert.deepEqual(paths.sort(), expected.sort())
})
