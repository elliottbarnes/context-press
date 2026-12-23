import { benchmark } from '../docs/samples.js'

// No body parser or query echo. Accept only six literal, public requests.
const query = /^\/api\/bench\?sample=(ferry|market)&budget=(160|300|500)$/

export default async function handler(req, res) {
  const reply = (code, fields) => {
    res.statusCode = code
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    res.end(JSON.stringify(fields))
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return reply(405, { error: 'GET required' })
  }
  const headers = req.headers
  if (headers['sec-fetch-site'] === 'cross-site' || headers['sec-fetch-site'] === 'same-site') {
    return reply(403, { error: 'Same origin only' })
  }
  if (headers['transfer-encoding'] !== undefined || headers['content-type'] !== undefined ||
      (headers['content-length'] !== undefined && headers['content-length'] !== '0')) {
    return reply(400, { error: 'No body allowed' })
  }
  const match = req.url.length <= 48 && query.exec(req.url)
  if (!match) return reply(400, { error: 'Invalid sample request' })
  try {
    return reply(200, await benchmark(match[1], Number(match[2])))
  } catch {
    return reply(500, { error: 'Comparison unavailable' })
  }
}
