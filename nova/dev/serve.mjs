// Serve o build como o Cloudflare Pages: aplica _headers e devolve index.html para rotas do app.
import { existsSync, readFileSync, statSync } from 'node:fs'
import http from 'node:http'
import { extname, join, normalize } from 'node:path'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
export function serve(dir, port, extraConnect = '') {
  const rules = []; for (const l of readFileSync(join(dir, '_headers'), 'utf8').split('\n')) if (l.startsWith('/')) rules.push([l.trim(), []]); else if (l.trim()) { const i = l.indexOf(':'); rules.at(-1)[1].push([l.slice(0, i).trim(), l.slice(i + 1).trim()]) }
  const s = http.createServer((q, r) => {
    const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); let f = join(dir, path)
    if (!existsSync(f) || statSync(f).isDirectory()) f = join(dir, 'index.html')
    for (const [p, hs] of rules) if (p.endsWith('*') ? path.startsWith(p.slice(0, -1)) : p === path) for (const [k, v] of hs) if (k !== 'Strict-Transport-Security') r.setHeader(k, k === 'Content-Security-Policy' ? v.replace("connect-src 'self'", `connect-src 'self' ${extraConnect}`) : v)
    r.setHeader('content-type', TYPES[extname(f)] ?? 'application/octet-stream'); r.end(readFileSync(f))
  })
  return new Promise((ok) => s.listen(port, '127.0.0.1', () => ok(s)))
}
