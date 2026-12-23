// Imita o roteamento do Supabase (/auth/v1 e /rest/v1) para os testes locais.
import http from 'node:http'
const up = { '/auth/v1': 54322, '/rest/v1': 54323 }
http.createServer((q, s) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': q.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
  if (q.method === 'OPTIONS') return s.writeHead(204, cors).end()
  const p = Object.keys(up).find((k) => q.url.startsWith(k))
  if (!p) return s.writeHead(404, cors).end()
  const headers = { ...q.headers }
  // Como o Supabase real: a chave pública não é um JWT de usuário.
  if (p === '/rest/v1' && headers.authorization === `Bearer ${headers.apikey}`) delete headers.authorization
  const r = http.request({ port: up[p], host: '127.0.0.1', path: q.url.slice(p.length) || '/', method: q.method, headers }, (a) => {
    const h = Object.fromEntries(Object.entries(a.headers).filter(([k]) => !k.startsWith('access-control')))
    s.writeHead(a.statusCode, { ...h, ...cors }); a.pipe(s)
  })
  r.on('error', () => s.writeHead(502, cors).end()); q.pipe(r)
}).listen(54321, '127.0.0.1')
