import { createServer } from 'node:http'
import { lstat, readFile } from 'node:fs/promises'
import handler from './api/bench.js'
import { files } from './site-files.mjs'

export function devServer() {
  const server = createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 8000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    const fail = (code, message) => {
      res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end(message)
    }
    const port = req.socket.localPort
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) return fail(403, 'Invalid host')
    try {
      if (req.url === '/api/bench' || req.url.startsWith('/api/bench?')) return await handler(req, res)
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.setHeader('Allow', 'GET, HEAD')
        return fail(405, 'Unsupported method')
      }
      const name = req.url === '/' ? 'index.html' : req.url.slice(1)
      if (!req.url.startsWith('/') || !files.has(name)) return fail(404, 'Not found')
      const path = new URL('./docs/' + name, import.meta.url)
      if (!(await lstat(path)).isFile()) return fail(404, 'Not found')
      const contents = await readFile(path)
      res.setHeader('Content-Type', files.get(name))
      // A static preview, even on localhost, should use the materialized samples.
      res.end(name === 'index.html'
        ? contents.toString().replace('<html lang="en">', '<html lang="en" data-lab="live">')
        : contents)
    } catch {
      fail(500, 'Unavailable')
    }
  })
  return server
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 8080)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use PORT from 1024 to 65535')
  devServer().listen(port, '127.0.0.1', () => console.log('Context Press at http://127.0.0.1:' + port + '/'))
}
